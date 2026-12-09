package stafftags

import (
	"context"
	"testing"
	"time"

	dmarkets "socialpredict/internal/domain/markets"
	"socialpredict/models"
	"socialpredict/models/modelstesting"
)

type fakeMarkets map[int64]float64

func (f fakeMarkets) GetMarketDetails(_ context.Context, id int64) (*dmarkets.MarketOverview, error) {
	p, ok := f[id]
	if !ok {
		return nil, dmarkets.ErrMarketNotFound
	}
	now := time.Now()
	changes := make([]dmarkets.ProbabilityPoint, 100)
	for i := range changes {
		changes[i] = dmarkets.ProbabilityPoint{Probability: p, Timestamp: now.Add(time.Duration(i) * time.Second)}
	}
	return &dmarkets.MarketOverview{Market: &dmarkets.Market{ID: id, QuestionTitle: "Q"}, LastProbability: p, ProbabilityChanges: changes}, nil
}

func TestNormalize(t *testing.T) {
	got, err := Normalize([]string{"  Main  Stage ", "main stage", "", "Day-2"})
	if err != nil || len(got) != 2 || got[0] != "main stage" || got[1] != "day-2" {
		t.Fatalf("got %v %v", got, err)
	}
	for _, bad := range []string{"-lead", "a<b", string(make([]rune, 41))} {
		if _, err := Normalize([]string{bad}); err == nil {
			t.Errorf("%q accepted", bad)
		}
	}
}

func TestSetAndBoard(t *testing.T) {
	db := modelstesting.NewFakeDB(t)
	market := modelstesting.GenerateMarket(3, "alice")
	if err := db.Create(&market).Error; err != nil {
		t.Fatal(err)
	}
	svc := NewService(db, fakeMarkets{3: 0.7})
	if _, err := svc.Set(models.CommentTargetMarket, 3, []string{"Stage", "late"}, "mod"); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.Set(models.CommentTargetMarket, 3, []string{"stage"}, "mod"); err != nil {
		t.Fatal(err)
	}
	if tags, _ := svc.ForTarget(models.CommentTargetMarket, 3); len(tags) != 1 || tags[0] != "stage" {
		t.Fatalf("tags %v", tags)
	}
	if _, err := svc.Set(models.CommentTargetMarket, 99, []string{"stage"}, "mod"); err != ErrNotFound {
		t.Fatalf("missing market: %v", err)
	}
	all, _ := svc.All()
	if len(all) != 1 || all[0].Count != 1 {
		t.Fatalf("all %v", all)
	}
	board, err := svc.Board(context.Background(), "Stage")
	if err != nil || len(board) != 1 {
		t.Fatalf("board %v %v", board, err)
	}
	a := board[0].Answers[0]
	if a.Probability != 0.7 || len(a.History) != HistoryPoints || a.Label != "Yes" {
		t.Fatalf("answer %+v", a)
	}
}
