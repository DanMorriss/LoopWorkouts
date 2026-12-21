import AVFoundation
import AudioToolbox
import Capacitor

/// One alarm to sound: when, its notes and how loud, and how to vibrate.
struct Alarm {
    /// When it sounds, in ms since 1970, as the app's own clock (`Date.now()`) has it.
    let at: Double
    let notes: [Note]
    let volume: Double
    /// Vibration, in ms on, off, on and so on, as `navigator.vibrate` takes it; empty for none.
    let vibration: [Double]

    struct Note {
        let frequency: Double
        /// Seconds after the alarm starts.
        let offset: Double
        /// Seconds.
        let length: Double
    }

    /// How long its notes take, in seconds.
    var seconds: Double { notes.map { $0.offset + $0.length }.max() ?? 0 }

    init?(_ object: JSObject) {
        guard let at = Alarm.number(object["at"]) else { return nil }
        self.at = at
        volume = Alarm.number(object["volume"]) ?? 0
        vibration = (object["vibration"] as? [Any] ?? []).compactMap(Alarm.number)
        notes = (object["notes"] as? [JSObject] ?? []).compactMap { note in
            guard let frequency = Alarm.number(note["frequency"]),
                  let offset = Alarm.number(note["offset"]),
                  let length = Alarm.number(note["length"]) else { return nil }
            return Note(frequency: frequency, offset: offset, length: length)
        }
    }

    private static func number(_ value: Any?) -> Double? {
        (value as? NSNumber)?.doubleValue
    }
}

/// Plays the workout's alarms from the app itself, rather than from the web page, which iOS
/// stops once the screen goes dark (ALM-2, see docs/native-apps.md). Each is played as it
/// comes due, by a timer here; and from the first booked to the last, the audio keeps going
/// (silence between them), which with `audio` in UIBackgroundModes keeps the app running locked.
/// Its sound is the web's (AlarmService), made here from the same notes, alongside other
/// apps' music and with the phone on silent, as the audio session is set in AppDelegate.
final class AlarmPlayer {
    private let engine = AVAudioEngine()
    /// Plays the alarms' sound.
    private let beeps = AVAudioPlayerNode()
    /// Plays silence round and round while there's something booked, to keep the app running.
    private let hum = AVAudioPlayerNode()
    private let format = AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 1)!
    private var timers: [DispatchSourceTimer] = []
    private var stopTimer: DispatchSourceTimer?

    init() {
        engine.attach(beeps)
        engine.attach(hum)
        engine.connect(beeps, to: engine.mainMixerNode, format: format)
        engine.connect(hum, to: engine.mainMixerNode, format: format)
        let center = NotificationCenter.default
        // A phone call or Siri stops the audio; carry on once it's over
        center.addObserver(
            forName: AVAudioSession.interruptionNotification, object: nil, queue: .main
        ) { [weak self] note in
            let type = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt)
                .flatMap(AVAudioSession.InterruptionType.init)
            if type == .ended {
                self?.restart()
            }
        }
        // So do headphones coming or going, which change the engine's output
        center.addObserver(
            forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main
        ) { [weak self] _ in
            self?.restart()
        }
    }

    /// Replaces whatever was booked with these alarms. One that's sounding plays out.
    func schedule(_ alarms: [Alarm]) {
        cancelTimers()
        let now = Date().timeIntervalSince1970 * 1000
        guard let lastEnd = alarms.map({ $0.at + $0.seconds * 1000 }).max(), lastEnd > now else {
            stop(afterMs: 1000)
            return
        }
        start()
        for alarm in alarms {
            let timer = DispatchSource.makeTimerSource(queue: .main)
            timer.schedule(
                deadline: .now() + max(0, alarm.at - now) / 1000, leeway: .milliseconds(2)
            )
            timer.setEventHandler { [weak self] in self?.sound(alarm) }
            timer.resume()
            timers.append(timer)
        }
        stop(afterMs: lastEnd - now + 1000)
    }

    /// Silences everything booked, and the alarm sounding.
    func cancel() {
        cancelTimers()
        beeps.stop()
        stop(afterMs: 0)
    }

    /// Plays one alarm now, e.g. to try it in Settings.
    func play(_ alarm: Alarm) {
        start()
        sound(alarm)
        if timers.isEmpty {
            stop(afterMs: alarm.seconds * 1000 + 1000)
        }
    }

    private func sound(_ alarm: Alarm) {
        if engine.isRunning, !alarm.notes.isEmpty, let buffer = buffer(for: alarm) {
            beeps.scheduleBuffer(buffer, at: nil)
            beeps.play()
        }
        vibrate(alarm.vibration)
    }

    /// Each "on" is a buzz at its time: an iPhone's is a fixed length, whatever's asked.
    private func vibrate(_ pattern: [Double]) {
        var at = 0.0
        for (i, length) in pattern.enumerated() {
            if i % 2 == 0 {
                DispatchQueue.main.asyncAfter(deadline: .now() + at / 1000) {
                    AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
                }
            }
            at += length
        }
    }

    /// The alarm's notes as sound: triangle waves, faded in over 10ms and out over the last
    /// 30ms so they don't click, as the web's are.
    private func buffer(for alarm: Alarm) -> AVAudioPCMBuffer? {
        let rate = format.sampleRate
        let frames = AVAudioFrameCount(alarm.seconds * rate) + 1
        guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames),
              let samples = buffer.floatChannelData?[0] else { return nil }
        buffer.frameLength = frames
        samples.initialize(repeating: 0, count: Int(frames))
        for note in alarm.notes {
            let first = Int(note.offset * rate)
            let count = Int(note.length * rate)
            for i in 0..<count where first + i < Int(frames) {
                let t = Double(i) / rate
                let fade = max(0, min(1, t / 0.01, (note.length - t) / 0.03))
                let phase = (note.frequency * t).truncatingRemainder(dividingBy: 1)
                let triangle = 1 - 4 * abs(phase - 0.5)
                samples[first + i] += Float(alarm.volume * fade * triangle)
            }
        }
        return buffer
    }

    private func start() {
        stopTimer?.cancel()
        stopTimer = nil
        guard !engine.isRunning else { return }
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, options: [.mixWithOthers])
        try? session.setActive(true)
        guard (try? engine.start()) != nil else { return }
        playHum()
        beeps.play()
    }

    /// After an interruption or a change of output, if there's still something booked.
    private func restart() {
        guard !timers.isEmpty || stopTimer != nil else { return }
        if !engine.isRunning {
            try? AVAudioSession.sharedInstance().setActive(true)
            guard (try? engine.start()) != nil else { return }
        }
        playHum()
        beeps.play()
    }

    private func playHum() {
        guard !hum.isPlaying,
              let silence = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 4410) else { return }
        silence.frameLength = 4410
        silence.floatChannelData?[0].initialize(repeating: 0, count: 4410)
        hum.scheduleBuffer(silence, at: nil, options: .loops)
        hum.play()
    }

    /// Lets the app sleep again once there's nothing left to play.
    private func stop(afterMs ms: Double) {
        stopTimer?.cancel()
        let timer = DispatchSource.makeTimerSource(queue: .main)
        timer.schedule(deadline: .now() + max(0, ms) / 1000)
        timer.setEventHandler { [weak self] in
            guard let self else { return }
            self.stopTimer = nil
            self.cancelTimers()
            self.hum.stop()
            self.beeps.stop()
            self.engine.stop()
            try? AVAudioSession.sharedInstance().setActive(
                false, options: .notifyOthersOnDeactivation
            )
        }
        timer.resume()
        stopTimer = timer
    }

    private func cancelTimers() {
        timers.forEach { $0.cancel() }
        timers = []
    }
}

/// `AlarmPlayer` for the web app: `src/app/shared/native/native-alarms.ts`.
@objc(AlarmPlayerPlugin)
public class AlarmPlayerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AlarmPlayerPlugin"
    public let jsName = "AlarmPlayer"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "schedule", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise)
    ]
    private let player = AlarmPlayer()

    @objc func schedule(_ call: CAPPluginCall) {
        let alarms = (call.getArray("alarms") as? [JSObject] ?? []).compactMap(Alarm.init)
        DispatchQueue.main.async {
            self.player.schedule(alarms)
            call.resolve()
        }
    }

    @objc func cancel(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.player.cancel()
            call.resolve()
        }
    }

    @objc func play(_ call: CAPPluginCall) {
        guard let alarm = call.getObject("alarm").flatMap(Alarm.init) else {
            call.reject("No alarm to play")
            return
        }
        DispatchQueue.main.async {
            self.player.play(alarm)
            call.resolve()
        }
    }
}
