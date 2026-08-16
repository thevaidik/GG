// Location: ios/GameGram/Views/OverlayControlsView.swift
import SwiftUI

public struct OverlayControlsView: View {
    public let game: GameItem
    public let currentScore: Int
    public let highScore: Int
    public let isMuted: Bool
    public let isLiked: Bool
    public let likeCount: Int
    public let onToggleLike: () -> Void
    public let onToggleMute: () -> Void
    public let onRestart: () -> Void
    public let onShare: () -> Void

    public init(
        game: GameItem,
        currentScore: Int,
        highScore: Int,
        isMuted: Bool,
        isLiked: Bool,
        likeCount: Int,
        onToggleLike: @escaping () -> Void,
        onToggleMute: @escaping () -> Void,
        onRestart: @escaping () -> Void,
        onShare: @escaping () -> Void = {}
    ) {
        self.game = game
        self.currentScore = currentScore
        self.highScore = highScore
        self.isMuted = isMuted
        self.isLiked = isLiked
        self.likeCount = likeCount
        self.onToggleLike = onToggleLike
        self.onToggleMute = onToggleMute
        self.onRestart = onRestart
        self.onShare = onShare
    }

    public var body: some View {
        ZStack {
            // Top HUD Layer
            VStack {
                topHUD
                Spacer()
            }
            .allowsHitTesting(false)

            // Right Action Bar Layer
            HStack {
                Spacer()
                rightActionBar
                    .padding(.trailing, 12)
                    .padding(.bottom, 100)
            }
            .allowsHitTesting(true)

            // Bottom HUD Layer
            VStack {
                Spacer()
                bottomHUD
                    .padding(.leading, 16)
                    .padding(.trailing, 80)
                    .padding(.bottom, 36)
            }
            .allowsHitTesting(false)
        }
    }

    private var topHUD: some View {
        VStack(spacing: 6) {
            HStack {
                // Category Pill
                Text("⚡ \(game.category.uppercased())")
                    .font(.system(size: 11, weight: .bold, design: .monospaced))
                    .foregroundColor(Color.cyan)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 4)
                    .background(Color.black.opacity(0.6))
                    .cornerRadius(12)
                    .overlay(
                        RoundedRectangle(cornerRadius: 12)
                            .stroke(Color.cyan.opacity(0.6), lineWidth: 1)
                    )

                Spacer()

                // High Score Badge
                HStack(spacing: 4) {
                    Image(systemName: "trophy.fill")
                        .font(.system(size: 11))
                        .foregroundColor(.yellow)
                    Text("BEST: \(highScore)")
                        .font(.system(size: 12, weight: .bold, design: .monospaced))
                        .foregroundColor(.white)
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
                .background(Color.black.opacity(0.6))
                .cornerRadius(12)
                .overlay(
                    RoundedRectangle(cornerRadius: 12)
                        .stroke(Color.yellow.opacity(0.6), lineWidth: 1)
                )
            }
            .padding(.horizontal, 16)
            .padding(.top, 56)

            // Live Score Display
            Text("\(currentScore)")
                .font(.system(size: 44, weight: .black, design: .rounded))
                .foregroundColor(.white)
                .shadow(color: Color.cyan.opacity(0.8), radius: 10, x: 0, y: 0)
        }
    }

    private var rightActionBar: some View {
        VStack(spacing: 20) {
            // Like Button
            Button(action: onToggleLike) {
                VStack(spacing: 4) {
                    Image(systemName: isLiked ? "heart.fill" : "heart")
                        .font(.system(size: 28))
                        .foregroundColor(isLiked ? .red : .white)
                        .scaleEffect(isLiked ? 1.15 : 1.0)
                        .animation(.spring(response: 0.2, dampingFraction: 0.5), value: isLiked)
                    Text("\(likeCount)")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundColor(.white)
                }
            }

            // Share Button
            Button(action: onShare) {
                VStack(spacing: 4) {
                    Image(systemName: "arrowshape.turn.up.right.fill")
                        .font(.system(size: 26))
                        .foregroundColor(.white)
                    Text("Share")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundColor(.white)
                }
            }

            // Mute Toggle Button
            Button(action: onToggleMute) {
                VStack(spacing: 4) {
                    Image(systemName: isMuted ? "speaker.slash.fill" : "speaker.wave.2.fill")
                        .font(.system(size: 24))
                        .foregroundColor(isMuted ? .gray : .cyan)
                    Text(isMuted ? "Muted" : "Sound")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundColor(.white)
                }
            }

            // Restart Button
            Button(action: onRestart) {
                VStack(spacing: 4) {
                    Image(systemName: "arrow.clockwise.circle.fill")
                        .font(.system(size: 26))
                        .foregroundColor(.yellow)
                    Text("Restart")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundColor(.white)
                }
            }
        }
        .padding(.vertical, 16)
        .padding(.horizontal, 8)
        .background(Color.black.opacity(0.35))
        .cornerRadius(24)
        .overlay(
            RoundedRectangle(cornerRadius: 24)
                .stroke(Color.white.opacity(0.15), lineWidth: 1)
        )
    }

    private var bottomHUD: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Text("@\(game.author.lowercased().replacingOccurrences(of: " ", with: "_"))")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(.white)
                Image(systemName: "checkmark.seal.fill")
                    .font(.system(size: 12))
                    .foregroundColor(.cyan)
            }

            Text(game.title)
                .font(.system(size: 18, weight: .heavy))
                .foregroundColor(.white)

            if !game.description.isEmpty {
                Text(game.description)
                    .font(.system(size: 13))
                    .foregroundColor(.white.opacity(0.85))
                    .lineLimit(2)
            }

            // Sound Ticker
            HStack(spacing: 6) {
                Image(systemName: "music.note")
                    .font(.system(size: 11))
                    .foregroundColor(.cyan)
                Text("\(game.title) OST • 128 BPM Original Synth")
                    .font(.system(size: 12, weight: .medium))
                    .foregroundColor(.white.opacity(0.9))
                    .lineLimit(1)
            }
            .padding(.top, 2)
        }
    }
}
