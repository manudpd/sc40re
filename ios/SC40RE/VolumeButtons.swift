import AVFoundation
import MediaPlayer
import UIKit

// Capta las teclas de volumen (móvil y mandos selfie BT, que envían Volume Up) sin cambiar el volumen
final class VolumeButtons: NSObject {
    private let onPress: (String) -> Void
    private weak var host: UIView?
    private var volumeView: MPVolumeView?
    private var observation: NSKeyValueObservation?
    private var base: Float = 0.5
    private var isOn = false

    init(onPress: @escaping (String) -> Void) {
        self.onPress = onPress
        super.init()
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(rearm), name: UIApplication.didBecomeActiveNotification, object: nil)
        center.addObserver(self, selector: #selector(interruption(_:)), name: AVAudioSession.interruptionNotification, object: nil)
    }

    func setOn(_ on: Bool, in host: UIView) {
        isOn = on
        self.host = host
        stop()
        if on { start() }
    }

    private func start() {
        guard let host = host else { return }
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setActive(true)
        } catch {
            print("VolumeButtons: \(error)")
        }
        // Con un MPVolumeView en la ventana, iOS no muestra su indicador de volumen
        let volumeView = MPVolumeView(frame: CGRect(x: 0, y: 0, width: 1, height: 1))
        volumeView.alpha = 0.01
        volumeView.isUserInteractionEnabled = false
        host.addSubview(volumeView)
        self.volumeView = volumeView
        // Múltiplo exacto de 1/16 (paso de iOS) entre 2/16 y 14/16: subir y bajar siempre cambian el volumen
        base = min(max((session.outputVolume * 16).rounded() / 16, 0.125), 0.875)
        observation = session.observe(\.outputVolume, options: [.old, .new]) { [weak self] _, change in
            DispatchQueue.main.async {
                self?.changed(to: change.newValue, from: change.oldValue)
            }
        }
        reset()
    }

    private func stop() {
        observation?.invalidate()
        observation = nil
        volumeView?.removeFromSuperview()
        volumeView = nil
    }

    private func changed(to new: Float?, from old: Float?) {
        // El cambio que provoca nuestro propio reset llega con el valor base: se ignora.
        // Solo cuenta un paso de 1/16: un cambio de ruta de audio o el Centro de control salta otra cantidad
        guard isOn, let new = new, new != old, abs(new - base) > 0.01,
              abs(abs(new - (old ?? base)) - 1.0 / 16) < 0.01 else { return }
        onPress(new > (old ?? base) ? "up" : "down")
        reset()
    }

    // Vuelve al volumen base con el slider del MPVolumeView (la única vía pública)
    private func reset() {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { [weak self] in
            guard let self = self, self.isOn,
                  let slider = self.volumeView?.subviews.compactMap({ $0 as? UISlider }).first else { return }
            slider.value = self.base
        }
    }

    // Al volver a primer plano o tras una interrupción (llamada, Siri) la sesión de audio se desactiva
    @objc private func rearm() {
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.isOn else { return }
            self.stop()
            self.start()
        }
    }

    @objc private func interruption(_ note: Notification) {
        guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              AVAudioSession.InterruptionType(rawValue: raw) == .ended else { return }
        rearm()
    }
}
