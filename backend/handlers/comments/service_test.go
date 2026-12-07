package comments

import (
	"errors"
	"testing"

	"socialpredict/models"
	"socialpredict/models/modelstesting"
)

func TestCommentThreadVotesAndModeration(t *testing.T) {
	db := modelstesting.NewFakeDB(t)
	alice := modelstesting.GenerateUser("alice", 0)
	alice.PersonalEmoji = "🦊"
	bob := modelstesting.GenerateUser("bob", 0)
	market := modelstesting.GenerateMarket(7, "alice")
	for _, row := range []any{&alice, &bob, &market} {
		if err := db.Create(row).Error; err != nil {
			t.Fatal(err)
		}
	}
	svc := NewService(db, nil)
	target := models.CommentTargetMarket

	if _, err := svc.Create(target, 999, nil, "alice", "hi"); !errors.Is(err, ErrTargetNotFound) {
		t.Fatalf("missing market: got %v", err)
	}
	if _, err := svc.Create(target, 7, nil, "alice", "   "); !errors.Is(err, ErrInvalidBody) {
		t.Fatalf("blank body: got %v", err)
	}

	root, err := svc.Create(target, 7, nil, "alice", "  first  ")
	if err != nil {
		t.Fatal(err)
	}
	if root.Body != "first" || root.DisplayName != alice.DisplayName || root.PersonalEmoji != "🦊" {
		t.Fatalf("unexpected root view: %+v", root)
	}
	if _, err := svc.Create(models.CommentTargetGroup, 7, &root.ID, "bob", "x"); err == nil {
		t.Fatal("expected reply across targets to be rejected")
	}
	reply, err := svc.Create(target, 7, &root.ID, "bob", "reply")
	if err != nil || reply.ParentID == nil || *reply.ParentID != root.ID {
		t.Fatalf("reply: %+v %v", reply, err)
	}

	if _, err := svc.Vote(root.ID, "bob", 1); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.Vote(root.ID, "alice", 1); err != nil {
		t.Fatal(err)
	}
	// Changing a vote replaces it rather than adding a second one.
	got, err := svc.Vote(root.ID, "bob", -1)
	if err != nil || got.Score != 0 || got.Upvotes != 1 || got.Downvotes != 1 || got.MyVote != -1 {
		t.Fatalf("after change: %+v %v", got, err)
	}
	if got, _ = svc.Vote(root.ID, "bob", 0); got.Score != 1 || got.MyVote != 0 {
		t.Fatalf("after clear: %+v", got)
	}
	if _, err := svc.Vote(root.ID, "bob", 2); !errors.Is(err, ErrInvalidVote) {
		t.Fatalf("bad vote: got %v", err)
	}

	if _, err := svc.SetHidden(root.ID, true, "admin"); err != nil {
		t.Fatal(err)
	}
	list, err := svc.List(target, 7, "alice")
	if err != nil || len(list) != 2 {
		t.Fatalf("list: %+v %v", list, err)
	}
	if !list[0].Hidden || list[0].Body != "" || list[0].Username != "" || list[1].Body != "reply" {
		t.Fatalf("hidden comment not redacted in public list: %+v", list)
	}
	if _, err := svc.Vote(root.ID, "bob", 1); !errors.Is(err, ErrCommentHidden) {
		t.Fatalf("vote on hidden: got %v", err)
	}

	admin, err := svc.AdminList(true)
	if err != nil || len(admin) != 1 || admin[0].Body != "first" || admin[0].HiddenBy != "admin" || admin[0].TargetTitle != "Test Market" {
		t.Fatalf("admin list: %+v %v", admin, err)
	}
	if got, _ := svc.SetHidden(root.ID, false, "admin"); got.Hidden || got.HiddenAt != nil {
		t.Fatalf("unhide: %+v", got)
	}

	if _, err := svc.Edit(root.ID, "bob", "hijack"); !errors.Is(err, ErrNotAuthor) {
		t.Fatalf("edit by non-author: got %v", err)
	}
	edited, err := svc.Edit(root.ID, "alice", " changed ")
	if err != nil || edited.Body != "changed" || edited.EditedAt == nil {
		t.Fatalf("edit: %+v %v", edited, err)
	}
	if _, err := svc.Delete(root.ID, "bob"); !errors.Is(err, ErrNotAuthor) {
		t.Fatalf("delete by non-author: got %v", err)
	}
	if _, err := svc.Delete(root.ID, "alice"); err != nil {
		t.Fatal(err)
	}
	list, _ = svc.List(target, 7, "")
	if !list[0].Deleted || list[0].Body != "" || list[0].Username != "" || len(list) != 2 {
		t.Fatalf("deleted comment should keep its place, redacted: %+v", list)
	}
	if _, err := svc.Edit(root.ID, "alice", "again"); !errors.Is(err, ErrCommentHidden) {
		t.Fatalf("edit deleted: got %v", err)
	}
}

func TestCountVisibleForCards(t *testing.T) {
	db := modelstesting.NewFakeDB(t)
	alice := modelstesting.GenerateUser("alice", 0)
	m1, m2 := modelstesting.GenerateMarket(1, "alice"), modelstesting.GenerateMarket(2, "alice")
	group := models.MarketGroup{ID: 1, QuestionTitle: "Group with the same id as market 1", Description: "d", CreatorUsername: "alice"}
	for _, row := range []any{&alice, &m1, &m2, &group} {
		if err := db.Create(row).Error; err != nil {
			t.Fatal(err)
		}
	}
	svc := NewService(db, nil)
	post := func(targetType string, id int64) *Comment {
		c, err := svc.Create(targetType, id, nil, "alice", "x")
		if err != nil {
			t.Fatal(err)
		}
		return c
	}
	post(models.CommentTargetMarket, 1)
	post(models.CommentTargetMarket, 1)
	hidden := post(models.CommentTargetMarket, 1)
	deleted := post(models.CommentTargetMarket, 1)
	post(models.CommentTargetGroup, 1)
	if _, err := svc.SetHidden(hidden.ID, true, "admin"); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.Delete(deleted.ID, "alice"); err != nil {
		t.Fatal(err)
	}

	got, err := svc.CountVisible([]int64{1, 2}, []int64{1})
	if err != nil {
		t.Fatal(err)
	}
	if got.Markets[1] != 2 || got.Groups[1] != 1 || len(got.Markets) != 1 {
		t.Fatalf("counts: %+v", got)
	}
	if only, _ := svc.CountVisible(nil, []int64{1}); len(only.Markets) != 0 || only.Groups[1] != 1 {
		t.Fatalf("groups only: %+v", only)
	}
	if _, err := svc.CountVisible(make([]int64, MaxCountTargets+1), nil); !errors.Is(err, ErrTooManyTargets) {
		t.Fatalf("cap: got %v", err)
	}
}
