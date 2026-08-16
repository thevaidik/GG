// Location: ios/GameGram/App/GameGramApp.swift
import SwiftUI

@main
struct GameGramApp: App {
    @StateObject private var viewModel = FeedViewModel()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            FeedView(viewModel: viewModel)
                .preferredColorScheme(.dark)
                .onChange(of: scenePhase) { oldPhase, newPhase in
                    viewModel.handleScenePhaseChange(newPhase)
                }
        }
    }
}
