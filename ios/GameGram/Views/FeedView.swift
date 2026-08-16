// Location: ios/GameGram/Views/FeedView.swift
import SwiftUI

public struct FeedView: View {
    @ObservedObject public var viewModel: FeedViewModel

    public init(viewModel: FeedViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            if viewModel.isLoading && viewModel.games.isEmpty {
                VStack(spacing: 12) {
                    ProgressView()
                        .tint(.cyan)
                    Text("Loading Games...")
                        .font(.system(size: 14, weight: .semibold, design: .monospaced))
                        .foregroundColor(.gray)
                }
            } else if viewModel.games.isEmpty {
                VStack(spacing: 16) {
                    Image(systemName: "gamecontroller.fill")
                        .font(.system(size: 48))
                        .foregroundColor(.gray)
                    Text("No games available")
                        .foregroundColor(.white)
                    Button("Retry") {
                        Task { await viewModel.loadFeed() }
                    }
                    .padding(.horizontal, 20)
                    .padding(.vertical, 8)
                    .background(Color.cyan)
                    .foregroundColor(.black)
                    .cornerRadius(8)
                }
            } else {
                ScrollView(.vertical, showsIndicators: false) {
                    LazyVStack(spacing: 0) {
                        ForEach(viewModel.games) { game in
                            GameCardView(
                                game: game,
                                isActive: viewModel.activeGameId == game.id,
                                isMuted: viewModel.isSoundMuted,
                                currentScore: viewModel.currentScores[game.id] ?? 0,
                                highScore: viewModel.highScores[game.id] ?? 0,
                                isLiked: viewModel.isLikedByGame[game.id] ?? false,
                                likeCount: viewModel.likeCountByGame[game.id] ?? 120,
                                onScoreUpdate: { score in
                                    viewModel.handleScoreUpdate(gameId: game.id, score: score)
                                },
                                onGameOver: { score, stats in
                                    viewModel.handleGameOver(gameId: game.id, finalScore: score, stats: stats)
                                },
                                onToggleMute: {
                                    viewModel.toggleMute()
                                },
                                onRestart: {
                                    viewModel.restartCurrentGame()
                                },
                                onToggleLike: {
                                    viewModel.toggleLike(for: game.id)
                                }
                            )
                            .containerRelativeFrame(.vertical, count: 1, span: 1, spacing: 0)
                            .id(game.id)
                        }
                    }
                    .scrollTargetLayout()
                }
                .scrollTargetBehavior(.paging)
                .scrollPosition(id: $viewModel.activeGameId)
                .ignoresSafeArea()
                .onChange(of: viewModel.activeGameId) { oldId, newId in
                    viewModel.handleActiveGameChanged(to: newId)
                }
            }

            // Game Over Modal Dialog
            if let gameOver = viewModel.gameOverState {
                GameOverModalView(
                    data: gameOver,
                    onPlayAgain: {
                        viewModel.playAgain(gameId: gameOver.gameId)
                    },
                    onDismiss: {
                        viewModel.dismissGameOver()
                    }
                )
                .transition(.opacity)
                .zIndex(100)
            }
        }
        .task {
            await viewModel.loadFeed()
        }
    }
}
