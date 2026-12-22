import Capacitor
import CoreHaptics
import Foundation
import UIKit

/// Trainwreck's haptics. The web side names a moment ("lock") or books a beat pulse ahead of time,
/// and this plays it on the Taptic Engine. Patterns carried over from the first iPhone app.
@objc(TWHapticsPlugin)
public class TWHapticsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TWHapticsPlugin"
    public let jsName = "TWHaptics"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pulse", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelPulse", returnType: CAPPluginReturnPromise)
    ]

    /// (seconds from the start, intensity 0 to 1, sharpness 0 to 1)
    private typealias Tap = (time: Double, intensity: Float, sharpness: Float)

    private static let moments: [String: [Tap]] = [
        "tick": [(0, 0.6, 0.7)],
        "firm": [(0, 0.95, 0.6)],
        "drop": [(0, 1.0, 0.4), (0.06, 0.5, 0.8)],
        "lock": [(0, 1.0, 0.2), (0.09, 1.0, 0.9), (0.18, 0.8, 0.9)],
        "success": [(0, 0.7, 0.6), (0.12, 0.85, 0.7), (0.26, 1.0, 0.9)],
        "wreck": [(0, 1.0, 0.1), (0.11, 1.0, 0.1), (0.2, 0.9, 0.1), (0.27, 0.8, 0.1), (0.33, 0.7, 0.1)]
    ]

    /// The motor and everything about it is only touched on this queue.
    private let queue = DispatchQueue(label: "trainwreck.haptics", qos: .userInteractive)
    private var engine: CHHapticEngine?
    private var running = false
    private var pulses: [CHHapticPatternPlayer] = []

    override public func load() {
        queue.async { self.startEngine() }
        NotificationCenter.default.addObserver(self, selector: #selector(cameBack), name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    deinit { NotificationCenter.default.removeObserver(self) }

    @objc private func cameBack() {
        queue.async { self.startEngine() }
    }

    private func startEngine() {
        guard !running, CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return }
        do {
            if engine == nil {
                let new = try CHHapticEngine()
                new.playsHapticsOnly = true
                new.isAutoShutdownEnabled = false
                new.stoppedHandler = { [weak self] _ in self?.queue.async { self?.running = false } }
                new.resetHandler = { [weak self] in
                    self?.queue.async {
                        self?.running = false
                        self?.startEngine()
                    }
                }
                engine = new
            }
            try engine?.start()
            running = true
        } catch {
            engine = nil
            running = false
        }
    }

    private func player(for taps: [Tap]) throws -> CHHapticPatternPlayer? {
        let events = taps.map { tap in
            CHHapticEvent(eventType: .hapticTransient, parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: tap.intensity),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: tap.sharpness)
            ], relativeTime: tap.time)
        }
        return try engine?.makePlayer(with: CHHapticPattern(events: events, parameters: []))
    }

    @objc func play(_ call: CAPPluginCall) {
        let taps = Self.moments[call.getString("name") ?? "tick"] ?? [(0, 0.6, 0.7)]
        queue.async {
            self.startEngine()
            do {
                try self.player(for: taps)?.start(atTime: CHHapticTimeImmediate)
            } catch {
                self.running = false
            }
        }
        call.resolve()
    }

    /// Taps booked for a moment on the wall clock, in milliseconds since 1970, as the web side's Date.now().
    @objc func pulse(_ call: CAPPluginCall) {
        let at = (call.getDouble("at") ?? 0) / 1000
        let rows = call.getArray("taps") ?? []
        let taps: [Tap] = rows.compactMap { row in
            guard let values = row as? [Any], values.count == 3 else { return nil }
            let numbers = values.compactMap { ($0 as? NSNumber)?.doubleValue }
            guard numbers.count == 3 else { return nil }
            return (max(0, numbers[0]), Float(numbers[1]), Float(numbers[2]))
        }
        call.resolve()
        guard !taps.isEmpty else { return }
        queue.async {
            self.startEngine()
            let wait = at - Date().timeIntervalSince1970
            // too late to line up with the kick, or a clock that makes no sense: skip it
            guard self.running, wait > -0.02, wait < 4, let engine = self.engine else { return }
            do {
                guard let player = try self.player(for: taps) else { return }
                try player.start(atTime: engine.currentTime + max(0, wait))
                self.pulses.append(player)
                if self.pulses.count > 4 { self.pulses.removeFirst() }
            } catch {
                self.running = false
            }
        }
    }

    @objc func cancelPulse(_ call: CAPPluginCall) {
        queue.async {
            self.pulses.forEach { try? $0.cancel() }
            self.pulses.removeAll()
        }
        call.resolve()
    }
}
