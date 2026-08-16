package store

import (
	"fmt"
	"math/rand"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"gamegram/backend/internal/models"
)

// TestChallenger_HighConcurrencyStress executes a heavy concurrent workload of 1,000 writes
// and 1,000 reads across all games, checking for data races, data corruption, and ranking invariants.
func TestChallenger_HighConcurrencyStress(t *testing.T) {
	s := NewStore()
	const numWriters = 500
	const numReaders = 500
	games := []string{"cyber-leap", "tap-speed", "memory-match"}

	var wg sync.WaitGroup
	wg.Add(numWriters + numReaders)

	var writeSuccessCount int64
	var readSuccessCount int64

	// Start concurrent writers
	for i := 0; i < numWriters; i++ {
		go func(id int) {
			defer wg.Done()
			gameID := games[id%len(games)]
			score := float64((id*17)%1000 + 1)
			resp, err := s.SubmitScore(models.ScoreSubmission{
				GameID:     gameID,
				PlayerID:   fmt.Sprintf("writer_%d", id),
				PlayerName: fmt.Sprintf("W_%d", id),
				Score:      score,
				SessionID:  fmt.Sprintf("sess_%d", id),
				Metadata:   map[string]interface{}{"idx": id},
			})
			if err != nil {
				t.Errorf("writer %d failed: %v", id, err)
				return
			}
			if resp.Status != "success" || resp.Rank < 1 {
				t.Errorf("writer %d invalid response: %+v", id, resp)
				return
			}
			atomic.AddInt64(&writeSuccessCount, 1)
		}(i)
	}

	// Start concurrent readers
	for i := 0; i < numReaders; i++ {
		go func(id int) {
			defer wg.Done()
			gameID := games[id%len(games)]
			limit := (id % 20) + 1
			lb, err := s.GetLeaderboard(gameID, limit)
			if err != nil {
				t.Errorf("reader %d failed: %v", id, err)
				return
			}
			if lb.GameID != gameID {
				t.Errorf("reader %d game mismatch: %s vs %s", id, lb.GameID, gameID)
				return
			}
			// Invariant check: leaderboard scores must be sorted descending
			for j := 0; j < len(lb.Leaderboard)-1; j++ {
				if lb.Leaderboard[j].Score < lb.Leaderboard[j+1].Score {
					t.Errorf("reader %d saw out-of-order leaderboard: pos %d (%v) < pos %d (%v)",
						id, j, lb.Leaderboard[j].Score, j+1, lb.Leaderboard[j+1].Score)
				}
				if lb.Leaderboard[j].Rank != j+1 {
					t.Errorf("reader %d saw invalid rank: got %d want %d", id, lb.Leaderboard[j].Rank, j+1)
				}
			}
			atomic.AddInt64(&readSuccessCount, 1)
		}(i)
	}

	wg.Wait()

	if writeSuccessCount != numWriters {
		t.Fatalf("expected %d successful writes, got %d", numWriters, writeSuccessCount)
	}
	if readSuccessCount != numReaders {
		t.Fatalf("expected %d successful reads, got %d", numReaders, readSuccessCount)
	}

	// Verify post-concurrency state for each game
	var totalEntriesRecorded int
	for _, gID := range games {
		lb, err := s.GetLeaderboard(gID, 1000)
		if err != nil {
			t.Fatalf("failed to fetch final leaderboard for %s: %v", gID, err)
		}
		totalEntriesRecorded += lb.TotalEntries

		// Verify strict descending sort
		for i := 0; i < len(lb.Leaderboard)-1; i++ {
			if lb.Leaderboard[i].Score < lb.Leaderboard[i+1].Score {
				t.Fatalf("final leaderboard %s out of order at idx %d (%v < %v)",
					gID, i, lb.Leaderboard[i].Score, lb.Leaderboard[i+1].Score)
			}
			if lb.Leaderboard[i].Rank != i+1 {
				t.Fatalf("final leaderboard %s invalid rank at idx %d: %d", gID, i, lb.Leaderboard[i].Rank)
			}
		}
	}

	if totalEntriesRecorded != numWriters {
		t.Fatalf("expected %d total entries across all games, got %d", numWriters, totalEntriesRecorded)
	}
}

// TestChallenger_DeterministicTieBreaking verifies that when scores are identical,
// earlier submissions receive higher rank.
func TestChallenger_DeterministicTieBreaking(t *testing.T) {
	s := NewStore()
	const tieCount = 20

	for i := 0; i < tieCount; i++ {
		time.Sleep(1 * time.Millisecond) // ensure timestamp separation
		resp, err := s.SubmitScore(models.ScoreSubmission{
			GameID:     "cyber-leap",
			PlayerID:   fmt.Sprintf("player_tie_%02d", i),
			PlayerName: fmt.Sprintf("TiePlayer %02d", i),
			Score:      1000.0, // all identical scores
		})
		if err != nil {
			t.Fatalf("SubmitScore failed: %v", err)
		}
		// The first submission is rank 1 (high score).
		// Each subsequent identical score submission must get rank i+1 and NOT be high score.
		expectedRank := i + 1
		if resp.Rank != expectedRank {
			t.Errorf("submission %d: resp.Rank = %d; want %d", i, resp.Rank, expectedRank)
		}
		expectedHighScore := (i == 0)
		if resp.IsHighScore != expectedHighScore {
			t.Errorf("submission %d: resp.IsHighScore = %v; want %v", i, resp.IsHighScore, expectedHighScore)
		}
	}

	lb, err := s.GetLeaderboard("cyber-leap", tieCount)
	if err != nil {
		t.Fatalf("GetLeaderboard failed: %v", err)
	}
	if len(lb.Leaderboard) != tieCount {
		t.Fatalf("expected %d leaderboard entries, got %d", tieCount, len(lb.Leaderboard))
	}

	// Verify order is player_tie_00, player_tie_01, ...
	for i := 0; i < tieCount; i++ {
		expectedPlayerID := fmt.Sprintf("player_tie_%02d", i)
		if lb.Leaderboard[i].PlayerID != expectedPlayerID {
			t.Errorf("lb[%d].PlayerID = %s; want %s", i, lb.Leaderboard[i].PlayerID, expectedPlayerID)
		}
		if lb.Leaderboard[i].Rank != i+1 {
			t.Errorf("lb[%d].Rank = %d; want %d", i, lb.Leaderboard[i].Rank, i+1)
		}
	}
}

// TestChallenger_ZeroScoreAllowed tests that score = 0 is a valid non-negative score.
func TestChallenger_ZeroScoreAllowed(t *testing.T) {
	s := NewStore()
	resp, err := s.SubmitScore(models.ScoreSubmission{
		GameID:   "cyber-leap",
		PlayerID: "player_zero",
		Score:    0,
	})
	if err != nil {
		t.Fatalf("score=0 should be valid, got error: %v", err)
	}
	if resp.Score != 0 || resp.Rank != 1 {
		t.Errorf("unexpected resp for score=0: %+v", resp)
	}
}

// TestChallenger_FloatsAndPrecision verifies handling of fractional scores.
func TestChallenger_FloatsAndPrecision(t *testing.T) {
	s := NewStore()

	_, _ = s.SubmitScore(models.ScoreSubmission{GameID: "cyber-leap", PlayerID: "p1", Score: 99.123})
	_, _ = s.SubmitScore(models.ScoreSubmission{GameID: "cyber-leap", PlayerID: "p2", Score: 99.456})
	_, _ = s.SubmitScore(models.ScoreSubmission{GameID: "cyber-leap", PlayerID: "p3", Score: 99.124})

	lb, err := s.GetLeaderboard("cyber-leap", 10)
	if err != nil {
		t.Fatalf("GetLeaderboard error: %v", err)
	}

	expectedOrder := []string{"p2", "p3", "p1"}
	for i, expected := range expectedOrder {
		if lb.Leaderboard[i].PlayerID != expected {
			t.Errorf("position %d: expected %s, got %s (score=%v)", i, expected, lb.Leaderboard[i].PlayerID, lb.Leaderboard[i].Score)
		}
	}
}

// BenchmarkStore_ConcurrentSubmissions benchmarks high-throughput score submissions under contention.
func BenchmarkStore_ConcurrentSubmissions(b *testing.B) {
	s := NewStore()
	b.ResetTimer()
	b.RunParallel(func(pb *testing.PB) {
		r := rand.New(rand.NewSource(time.Now().UnixNano()))
		for pb.Next() {
			_, _ = s.SubmitScore(models.ScoreSubmission{
				GameID:   "cyber-leap",
				PlayerID: fmt.Sprintf("p_%d", r.Intn(10000)),
				Score:    float64(r.Intn(1000)),
			})
		}
	})
}
