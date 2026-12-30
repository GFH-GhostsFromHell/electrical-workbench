import SwiftUI
import Foundation

/// Toronto's weather for the picture behind sign-in. The portal reads it from Environment Canada; the
/// request carries nothing about the person. Without an answer, as when offline, the picture stays plain.
struct SignInWeather: Decodable, Equatable {
    let sky: String?
    let words: String?
    let celsius: Int?
    let night: Bool?

    private static let names: [String: String] = ["clear": "Clear", "cloudy": "Cloudy", "fog": "Fog", "rain": "Rain", "snow": "Snow"]
    var known: Bool { Self.names[sky ?? ""] != nil }
    var moves: Bool { sky == "rain" || sky == "snow" }
    var line: String {
        let name: String = words ?? Self.names[sky ?? ""] ?? ""
        let warmth: String = celsius.map { ", " + String($0).replacingOccurrences(of: "-", with: "−") + " °C" } ?? ""
        return "Toronto: " + name + warmth + " · Environment Canada"
    }

    static func ask() async -> SignInWeather? {
        var request = URLRequest(url: PortalEndpoint.root.appendingPathComponent("api/public/weather"), timeoutInterval: 60)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.httpShouldHandleCookies = false
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200,
              let weather = try? JSONDecoder().decode(SignInWeather.self, from: data), weather.known else { return nil }
        return weather
    }
}

/// Drawn over the picture and under the form. The numbers match the website, Android and Windows.
struct SignInSky: View {
    let weather: SignInWeather
    /// Midnight is a night picture: a moon in place of the sun, darker haze and paler rain.
    let dark: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion || !weather.moves)) { timeline in
            Canvas { context, size in
                let seconds = timeline.date.timeIntervalSinceReferenceDate
                let time: Double = reduceMotion ? 0 : seconds.truncatingRemainder(dividingBy: 12) / 12
                draw(context, size, time)
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private func color(_ hex: UInt32, _ alpha: Double) -> Color {
        Color(red: Double(hex >> 16 & 0xFF) / 255, green: Double(hex >> 8 & 0xFF) / 255, blue: Double(hex & 0xFF) / 255, opacity: alpha)
    }

    private func tint(_ day: UInt32, _ dayAlpha: Double, _ night: UInt32, _ nightAlpha: Double) -> Color {
        dark ? color(night, nightAlpha) : color(day, dayAlpha)
    }

    private func veil(_ context: GraphicsContext, _ size: CGSize, _ stops: [Gradient.Stop]) {
        context.fill(Path(CGRect(origin: .zero, size: size)),
                     with: .linearGradient(Gradient(stops: stops), startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)))
    }

    private func part(_ n: Double) -> Double { n - n.rounded(.down) }

    private func draw(_ context: GraphicsContext, _ size: CGSize, _ time: Double) {
        let w = Double(size.width), h = Double(size.height)
        switch weather.sky {
        case "clear" where dark || weather.night != true:
            let sun = w > h ? CGPoint(x: w * 0.54, y: h * 0.12) : CGPoint(x: w * 0.86, y: h * 0.07)
            let glow = Gradient(stops: [.init(color: tint(0xFFD666, 0.95, 0xBED6F0, 0.4), location: 0), .init(color: tint(0xFFE496, 0.45, 0x96B9DC, 0.12), location: 0.3),
                                        .init(color: tint(0xFFECB4, 0, 0x96B9DC, 0), location: 1)])
            context.fill(Path(CGRect(origin: .zero, size: size)),
                         with: .radialGradient(glow, center: sun, startRadius: 0, endRadius: max(w, h) * 0.38))
            let r = min(w, h) * 0.045
            context.fill(Path(ellipseIn: CGRect(x: Double(sun.x) - r, y: Double(sun.y) - r, width: 2 * r, height: 2 * r)), with: .color(tint(0xFFCF4D, 1, 0xE6EEFA, 1)))
        case "cloudy":
            veil(context, size, [.init(color: tint(0x8A9CAC, 0.5, 0x344658, 0.6), location: 0), .init(color: tint(0x8A9CAC, 0.12, 0x344658, 0.15), location: 0.75),
                                 .init(color: tint(0x8A9CAC, 0.12, 0x344658, 0.15), location: 1)])
        case "fog":
            veil(context, size, [.init(color: tint(0xECF0F3, 0.55, 0x4E6276, 0.35), location: 0), .init(color: tint(0xECF0F3, 0.88, 0x4E6276, 0.7), location: 0.55),
                                 .init(color: tint(0xECF0F3, 0.8, 0x4E6276, 0.6), location: 1)])
        case "rain":
            veil(context, size, [.init(color: tint(0x74899A, 0.5, 0x26384A, 0.5), location: 0), .init(color: tint(0x74899A, 0.25, 0x26384A, 0.25), location: 1)])
            var streaks = Path()
            for i in 0..<90 {
                let n = Double(i), falls = Double(12 + i % 5)
                let y: Double = part(n * 0.7548777 + time * falls) * 1.1 - 0.05
                let x: Double = part(n * 0.6180339) * 1.1 - y * 0.06
                streaks.move(to: CGPoint(x: x * w, y: y * h))
                streaks.addLine(to: CGPoint(x: x * w - h * 0.0022, y: y * h + h * 0.036))
            }
            context.stroke(streaks, with: .color(tint(0x3A607E, 0.5, 0xA8CCE6, 0.45)), style: StrokeStyle(lineWidth: 1.4, lineCap: .round))
        case "snow":
            veil(context, size, [.init(color: tint(0x8498A9, 0.55, 0x2C3E52, 0.45), location: 0), .init(color: tint(0x8498A9, 0.2, 0x2C3E52, 0.15), location: 1)])
            var flakes = Path()
            for i in 0..<90 {
                let n = Double(i), falls = Double(1 + i % 2), r = 1.4 + Double(i % 4) * 0.8
                let y: Double = part(n * 0.7548777 + time * falls) * 1.06 - 0.03
                let sway: Double = 0.012 * sin(2 * Double.pi * (2 * time + n * 0.37))
                let x: Double = part(n * 0.6180339) + sway
                flakes.addEllipse(in: CGRect(x: x * w - r, y: y * h - r, width: 2 * r, height: 2 * r))
            }
            context.fill(flakes, with: .color(color(0xFFFFFF, 0.95)))
        default: break
        }
    }
}
