package marketedits

import (
	"errors"
	"strings"
	"testing"

	dmarkets "socialpredict/internal/domain/markets"
	"socialpredict/models"
	"socialpredict/models/modelstesting"
	"socialpredict/security"
)

func TestEditsByModeratorCreatorOnlyWithHistory(t *testing.T) {
	db := modelstesting.NewFakeDB(t)
	user := func(name, userType, status string) models.User {
		u := modelstesting.GenerateUser(name, 0)
		u.UserType, u.ModeratorStatus = userType, status
		return u
	}
	mod, other, regular, suspended := user("mod", "MODERATOR", "active"), user("other", "MODERATOR", "active"), user("reg", "REGULAR", "none"), user("susp", "MODERATOR", "suspended")
	market := modelstesting.GenerateMarket(1, "mod")
	byRegular := modelstesting.GenerateMarket(2, "reg")
	bySuspended := modelstesting.GenerateMarket(3, "susp")
	resolved := modelstesting.GenerateMarket(4, "mod")
	resolved.IsResolved = true
	childA, childB := modelstesting.GenerateMarket(10, "mod"), modelstesting.GenerateMarket(11, "mod")
	group := models.MarketGroup{ID: 5, QuestionTitle: "Who wins?", Description: "Old group text", CreatorUsername: "mod", LifecycleStatus: "published"}
	for _, row := range []any{&mod, &other, &regular, &suspended, &market, &byRegular, &bySuspended, &resolved, &childA, &childB, &group,
		&models.MarketGroupMember{GroupID: 5, MarketID: 10, AnswerLabel: "Alice", DisplayOrder: 0},
		&models.MarketGroupMember{GroupID: 5, MarketID: 11, AnswerLabel: "Bob", DisplayOrder: 1}} {
		if err := db.Create(row).Error; err != nil {
			t.Fatal(err)
		}
	}
	svc := NewService(db, security.NewSecurityService())

	for _, tc := range []struct {
		editor string
		id     int64
		want   error
	}{
		{"other", 1, ErrForbidden}, // a moderator, but not the creator
		{"reg", 2, ErrForbidden},   // the creator, but not a moderator
		{"susp", 3, ErrForbidden},  // the creator, but suspended
		{"mod", 4, ErrResolved},
		{"mod", 10, ErrInGroup},
		{"mod", 999, ErrNotFound},
	} {
		if _, err := svc.EditMarket(tc.editor, tc.id, "New title", "New text"); !errors.Is(err, tc.want) {
			t.Fatalf("%s editing %d: got %v, want %v", tc.editor, tc.id, err, tc.want)
		}
	}
	var invalid *InvalidInputError
	for _, title := range []string{"   ", strings.Repeat("x", 161), "<script>alert(1)</script>"} {
		if _, err := svc.EditMarket("mod", 1, title, "ok"); !errors.As(err, &invalid) {
			t.Fatalf("title %q: got %v", title, err)
		}
	}

	text, err := svc.EditMarket("mod", 1, "  Fixed tyop  ", "Fixed description")
	if err != nil || text.QuestionTitle != "Fixed tyop" {
		t.Fatalf("edit: %+v %v", text, err)
	}
	if _, err := svc.EditMarket("mod", 1, "Fixed tyop", "Fixed description"); err != nil {
		t.Fatal(err) // unchanged: no new history entry
	}
	var saved models.Market
	db.First(&saved, 1)
	history, _ := svc.History(models.CommentTargetMarket, 1)
	if saved.QuestionTitle != "Fixed tyop" || len(history) != 1 || history[0].OldTitle != "Test Market" || history[0].NewDescription != "Fixed description" || history[0].EditedBy != "mod" {
		t.Fatalf("saved %q, history %+v", saved.QuestionTitle, history)
	}

	if _, ids, err := svc.EditGroup("mod", 5, "Who will win?", "New group text"); err != nil || len(ids) != 2 {
		t.Fatalf("group edit: %v %v", ids, err)
	}
	if gh, _ := svc.History(models.CommentTargetGroup, 5); len(gh) != 1 || gh[0].OldTitle != "Who wins?" || gh[0].NewTitle != "Who will win?" {
		t.Fatalf("group history: %+v", gh)
	}
	var a models.Market
	db.First(&a, 10)
	wantTitle, wantDescription := dmarkets.MarketGroupChildText("Who will win?", "New group text", "Alice")
	if a.QuestionTitle != wantTitle || a.Description != wantDescription || !strings.HasPrefix(a.QuestionTitle, "Who will win?") {
		t.Fatalf("answer market not regenerated: %q / %q", a.QuestionTitle, a.Description)
	}
	if _, _, err := svc.EditGroup("other", 5, "Hijack", ""); !errors.Is(err, ErrForbidden) {
		t.Fatalf("group by non-creator: %v", err)
	}
}
