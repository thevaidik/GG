// Location: ios/GameGram/Views/GameOverModalView.swift
import SwiftUI

public struct GameOverModalView: View {
    public let data: GameOverData
    public let onPlayAgain: () -> Void
    public let onDismiss: () -> Void

    public init(
        data: GameOverData,
        onPlayAgain: @escaping () -> Void,
        onDismiss: @escaping () -> Void
    ) {
        self.data = data
        self.onPlayAgain = onPlayAgain
        self.onDismiss = onDismiss
    }

    public var body: some View {
        ZStack {
            Color.black.opacity(0.75)
                .ignoresSafeArea()
                .onTapGesture {
                    onDismiss()
                }

            VStack(spacing: 20) {
                // Header Title
                VStack(spacing: 4) {
                    Text("GAME OVER")
                        .font(.system(size: 28, weight: .black, design: .monospaced))
                        .foregroundColor(Color.red)
                        .shadow(color: Color.red.opacity(0.8), radius: 8, x: 0, y: 0)

                    if data.isNewHighScore {
                        Text("🎉 NEW HIGH SCORE! 🎉")
                            .font(.system(size: 13, weight: .bold, design: .rounded))
                            .foregroundColor(.yellow)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 3)
                            .background(Color.yellow.opacity(0.2))
                            .cornerRadius(8)
                    }
                }

                // Scores Section
                HStack(spacing: 32) {
                    VStack(spacing: 4) {
                        Text("FINAL SCORE")
                            .font(.system(size: 11, weight: .bold, design: .monospaced))
                            .foregroundColor(.gray)
                        Text("\(data.score)")
                            .font(.system(size: 36, weight: .black, design: .rounded))
                            .foregroundColor(.white)
                    }

                    VStack(spacing: 4) {
                        Text("BEST SCORE")
                            .font(.system(size: 11, weight: .bold, design: .monospaced))
                            .foregroundColor(.gray)
                        Text("\(data.highScore)")
                            .font(.system(size: 36, weight: .black, design: .rounded))
                            .foregroundColor(.yellow)
                    }
                }

                if let rank = data.rank {
                    HStack(spacing: 6) {
                        Image(systemName: "globe")
                            .font(.system(size: 13))
                            .foregroundColor(.cyan)
                        Text("Rank #\(rank) on Leaderboard")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundColor(.cyan)
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .background(Color.cyan.opacity(0.15))
                    .cornerRadius(12)
                }

                // Action Buttons
                VStack(spacing: 10) {
                    Button(action: onPlayAgain) {
                        HStack {
                            Image(systemName: "play.fill")
                            Text("PLAY AGAIN")
                        }
                        .font(.system(size: 16, weight: .heavy, design: .monospaced))
                        .foregroundColor(.black)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 14)
                        .background(
                            LinearGradient(colors: [Color.cyan, Color.green], startPoint: .leading, endPoint: .trailing)
                        )
                        .cornerRadius(14)
                        .shadow(color: Color.cyan.opacity(0.6), radius: 8, x: 0, y: 4)
                    }

                    Button(action: onDismiss) {
                        Text("Back to Feed")
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundColor(.white.opacity(0.8))
                            .padding(.vertical, 8)
                    }
                }
                .padding(.top, 6)
            }
            .padding(28)
            .background(
                RoundedRectangle(cornerRadius: 24)
                    .fill(Color(red: 0.08, green: 0.1, blue: 0.15).opacity(0.95))
                    .overlay(
                        RoundedRectangle(cornerRadius: 24)
                            .stroke(
                                LinearGradient(colors: [Color.cyan.opacity(0.8), Color.purple.opacity(0.8)], startPoint: .topLeading, endPoint: .bottomTrailing),
                                lineWidth: 1.5
                            )
                    )
            )
            .padding(.horizontal, 32)
        }
    }
}
