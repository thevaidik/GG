package store

import (
	"fmt"
	"sync"
	"testing"
	"time"

	"gamegram/backend/internal/models"
)

func TestStore_DefaultSeedGames(t *testing.T) {
	s := NewStore()

	if count := s.GamesCount(); count != 8 {
		t.Fatalf("expected 8 default seed games, got %d", count)
	}

	games := s.GetAllGames()
	if len(games) != 8 {
		t.Fatalf("expected 8 games from GetAllGames, got %d", len(games))
	}

	expectedIDs := []string{"cyber-leap", "tap-speed", "memory-match", "neon-pong", "flappy-box", "cyber-snake", "color-match", "reaction-timer"}
	for i, expectedID := range expectedIDs {
		if games[i].ID != expectedID {
			t.Errorf("games[%d].ID = %s; want %s", i, games[i].ID, expectedID)
		}
	}
}

func TestStore_GetGameDetail(t *testing.T) {
	s := NewStore()

	game, ok := s.GetGame("cyber-leap")
	if !ok {
		t.Fatalf("expected cyber-leap to be found")
	}
	if game.Title != "Cyber Leap" {
		t.Errorf("game.Title = %s; want 'Cyber Leap'", game.Title)
	}
	if game.Orientation != "portrait" {
		t.Errorf("game.Orientation = %s; want 'portrait'", game.Orientation)
	}

	_, ok = s.GetGame("nonexistent-game")
	if ok {
		t.Errorf("expected nonexistent-game to not be found")
	}
}

func TestStore_RegisterGame(t *testing.T) {
	s := NewStore()

	newGame := models.Game{
		ID:          "space-blaster",
		Title:       "Space Blaster",
		Description: "Shoot alien invaders in deep space",
		Version:     "1.0.0",
		EntryPoint:  "/games/space-blaster/index.html",
		Category:    "action",
		Orientation: "portrait",
		AspectRatio: "9:16",
		Author:      "GameGram Studio",
	}

	s.RegisterGame(newGame)

	if s.GamesCount() != 9 {
		t.Fatalf("expected 9 games after registration, got %d", s.GamesCount())
	}

	retrieved, ok := s.GetGame("space-blaster")
	if !ok {
		t.Fatalf("expected space-blaster to be found")
	}
	if retrieved.Title != "Space Blaster" {
		t.Errorf("retrieved.Title = %s; want 'Space Blaster'", retrieved.Title)
	}
}

func TestStore_SubmitScore_Single(t *testing.T) {
	s := NewStore()

	sub := models.ScoreSubmission{
		GameID:     "cyber-leap",
		PlayerID:   "usr_101",
		PlayerName: "Alice",
		Score:      420,
		Metadata:   map[string]interface{}{"combo": 4},
	}

	resp, err := s.SubmitScore(sub)
	if err != nil {
		t.Fatalf("SubmitScore failed: %v", err)
	}

	if resp.Status != "success" {
		t.Errorf("resp.Status = %s; want 'success'", resp.Status)
	}
	if resp.ScoreID == "" {
		t.Errorf("expected non-empty score_id")
	}
	if resp.Rank != 1 {
		t.Errorf("resp.Rank = %d; want 1", resp.Rank)
	}
	if !resp.IsHighScore {
		t.Errorf("resp.IsHighScore = false; want true")
	}
	if resp.PlayerName != "Alice" {
		t.Errorf("resp.PlayerName = %s; want 'Alice'", resp.PlayerName)
	}
}

func TestStore_SubmitScore_AnonymousPlayer(t *testing.T) {
	s := NewStore()

	sub := models.ScoreSubmission{
		GameID:   "cyber-leap",
		PlayerID: "usr_anon",
		Score:    100,
	}

	resp, err := s.SubmitScore(sub)
	if err != nil {
		t.Fatalf("SubmitScore failed: %v", err)
	}

	if resp.PlayerName != "Anonymous Player" {
		t.Errorf("resp.PlayerName = %s; want 'Anonymous Player'", resp.PlayerName)
	}
}

func TestStore_SubmitScore_RankingAndTies(t *testing.T) {
	s := NewStore()

	// 1. Submit score 100
	time.Sleep(2 * time.Millisecond)
	r1, err := s.SubmitScore(models.ScoreSubmission{GameID: "cyber-leap", PlayerID: "p1", Score: 100})
	if err != nil || r1.Rank != 1 || !r1.IsHighScore {
		t.Fatalf("first score 100 should be rank 1 and high score, got rank %d is_high_score %v", r1.Rank, r1.IsHighScore)
	}

	// 2. Submit score 200 (new high score)
	time.Sleep(2 * time.Millisecond)
	r2, err := s.SubmitScore(models.ScoreSubmission{GameID: "cyber-leap", PlayerID: "p2", Score: 200})
	if err != nil || r2.Rank != 1 || !r2.IsHighScore {
		t.Fatalf("score 200 should be rank 1 and high score, got rank %d is_high_score %v", r2.Rank, r2.IsHighScore)
	}

	// 3. Submit score 50 (lowest score)
	time.Sleep(2 * time.Millisecond)
	r3, err := s.SubmitScore(models.ScoreSubmission{GameID: "cyber-leap", PlayerID: "p3", Score: 50})
	if err != nil || r3.Rank != 3 || r3.IsHighScore {
		t.Fatalf("score 50 should be rank 3 and not high score, got rank %d is_high_score %v", r3.Rank, r3.IsHighScore)
	}

	// 4. Submit score 200 (tie with p2) -> should be rank 2 (since submitted later)
	time.Sleep(2 * time.Millisecond)
	r4, err := s.SubmitScore(models.ScoreSubmission{GameID: "cyber-leap", PlayerID: "p4", Score: 200})
	if err != nil || r4.Rank != 2 || r4.IsHighScore {
		t.Fatalf("tie score 200 should be rank 2 and not high score, got rank %d is_high_score %v", r4.Rank, r4.IsHighScore)
	}

	// Query leaderboard
	lb, err := s.GetLeaderboard("cyber-leap", 10)
	if err != nil {
		t.Fatalf("GetLeaderboard failed: %v", err)
	}
	if lb.TotalEntries != 4 {
		t.Fatalf("expected 4 total entries, got %d", lb.TotalEntries)
	}
	if len(lb.Leaderboard) != 4 {
		t.Fatalf("expected 4 leaderboard items, got %d", len(lb.Leaderboard))
	}

	expectedScores := []float64{200, 200, 100, 50}
	expectedPlayers := []string{"p2", "p4", "p1", "p3"}
	for i := range lb.Leaderboard {
		if lb.Leaderboard[i].Score != expectedScores[i] {
			t.Errorf("lb[%d].Score = %v; want %v", i, lb.Leaderboard[i].Score, expectedScores[i])
		}
		if lb.Leaderboard[i].PlayerID != expectedPlayers[i] {
			t.Errorf("lb[%d].PlayerID = %v; want %v", i, lb.Leaderboard[i].PlayerID, expectedPlayers[i])
		}
		if lb.Leaderboard[i].Rank != i+1 {
			t.Errorf("lb[%d].Rank = %d; want %d", i, lb.Leaderboard[i].Rank, i+1)
		}
	}
}

func TestStore_Leaderboard_Limit(t *testing.T) {
	s := NewStore()

	for i := 1; i <= 20; i++ {
		_, err := s.SubmitScore(models.ScoreSubmission{
			GameID:   "cyber-leap",
			PlayerID: fmt.Sprintf("p_%d", i),
			Score:    float64(i * 10),
		})
		if err != nil {
			t.Fatalf("SubmitScore failed for i=%d: %v", i, err)
		}
	}

	// Limit 5
	lb5, err := s.GetLeaderboard("cyber-leap", 5)
	if err != nil {
		t.Fatalf("GetLeaderboard(5) failed: %v", err)
	}
	if len(lb5.Leaderboard) != 5 {
		t.Errorf("expected 5 entries, got %d", len(lb5.Leaderboard))
	}
	if lb5.TotalEntries != 20 {
		t.Errorf("expected total_entries=20, got %d", lb5.TotalEntries)
	}

	// Default limit when 0 passed
	lbDef, err := s.GetLeaderboard("cyber-leap", 0)
	if err != nil {
		t.Fatalf("GetLeaderboard(0) failed: %v", err)
	}
	if len(lbDef.Leaderboard) != 10 {
		t.Errorf("expected default 10 entries, got %d", len(lbDef.Leaderboard))
	}

	// Max limit clamped to 100
	lb150, err := s.GetLeaderboard("cyber-leap", 150)
	if err != nil {
		t.Fatalf("GetLeaderboard(150) failed: %v", err)
	}
	if len(lb150.Leaderboard) != 20 {
		t.Errorf("expected 20 entries, got %d", len(lb150.Leaderboard))
	}
}

func TestStore_ValidationErrors(t *testing.T) {
	s := NewStore()

	// Unknown Game ID
	_, err := s.SubmitScore(models.ScoreSubmission{
		GameID:   "unknown-game",
		PlayerID: "p1",
		Score:    100,
	})
	if err != ErrGameNotFound {
		t.Errorf("expected ErrGameNotFound, got %v", err)
	}

	// Missing Player ID
	_, err = s.SubmitScore(models.ScoreSubmission{
		GameID: "cyber-leap",
		Score:  100,
	})
	if err != ErrInvalidPlayerID {
		t.Errorf("expected ErrInvalidPlayerID, got %v", err)
	}

	// Negative Score
	_, err = s.SubmitScore(models.ScoreSubmission{
		GameID:   "cyber-leap",
		PlayerID: "p1",
		Score:    -10,
	})
	if err != ErrInvalidScore {
		t.Errorf("expected ErrInvalidScore, got %v", err)
	}

	// Leaderboard for unknown game
	_, err = s.GetLeaderboard("unknown-game", 10)
	if err != ErrGameNotFound {
		t.Errorf("expected ErrGameNotFound, got %v", err)
	}
}

func TestStore_Reset(t *testing.T) {
	s := NewStore()

	_, err := s.SubmitScore(models.ScoreSubmission{
		GameID:   "cyber-leap",
		PlayerID: "p1",
		Score:    500,
	})
	if err != nil {
		t.Fatalf("SubmitScore failed: %v", err)
	}

	lb, _ := s.GetLeaderboard("cyber-leap", 10)
	if lb.TotalEntries != 1 {
		t.Fatalf("expected 1 entry before reset, got %d", lb.TotalEntries)
	}

	s.Reset()

	lbAfter, _ := s.GetLeaderboard("cyber-leap", 10)
	if lbAfter.TotalEntries != 0 {
		t.Fatalf("expected 0 entries after reset, got %d", lbAfter.TotalEntries)
	}
	if len(lbAfter.Leaderboard) != 0 {
		t.Fatalf("expected empty leaderboard slice after reset, got %d", len(lbAfter.Leaderboard))
	}
}

func TestStore_ConcurrentSafety(t *testing.T) {
	s := NewStore()
	const numWriters = 100
	const numReaders = 50

	var wg sync.WaitGroup
	wg.Add(numWriters + numReaders)

	// Launch writers
	for i := 0; i < numWriters; i++ {
		go func(id int) {
			defer wg.Done()
			gameID := "cyber-leap"
			if id%2 == 0 {
				gameID = "tap-speed"
			}
			_, err := s.SubmitScore(models.ScoreSubmission{
				GameID:     gameID,
				PlayerID:   fmt.Sprintf("user_%d", id),
				PlayerName: fmt.Sprintf("Player %d", id),
				Score:      float64(id * 5),
			})
			if err != nil {
				t.Errorf("concurrent SubmitScore error: %v", err)
			}
		}(i)
	}

	// Launch readers
	for i := 0; i < numReaders; i++ {
		go func(id int) {
			defer wg.Done()
			gameID := "cyber-leap"
			if id%2 == 0 {
				gameID = "tap-speed"
			}
			_, err := s.GetLeaderboard(gameID, 10)
			if err != nil {
				t.Errorf("concurrent GetLeaderboard error: %v", err)
			}
			_ = s.GetAllGames()
			_ = s.GamesCount()
		}(i)
	}

	wg.Wait()

	lbCyber, err := s.GetLeaderboard("cyber-leap", 100)
	if err != nil {
		t.Fatalf("GetLeaderboard error: %v", err)
	}
	if lbCyber.TotalEntries != 50 {
		t.Errorf("expected 50 entries in cyber-leap, got %d", lbCyber.TotalEntries)
	}

	lbTap, err := s.GetLeaderboard("tap-speed", 100)
	if err != nil {
		t.Fatalf("GetLeaderboard error: %v", err)
	}
	if lbTap.TotalEntries != 50 {
		t.Errorf("expected 50 entries in tap-speed, got %d", lbTap.TotalEntries)
	}
}
