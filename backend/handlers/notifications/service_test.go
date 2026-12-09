package notifications

import (
	"errors"
	"testing"

	"socialpredict/handlers/comments"
	"socialpredict/models"
	"socialpredict/models/modelstesting"
)

func TestReplyNotificationsAndReadState(t *testing.T) {
	db := modelstesting.NewFakeDB(t)
	alice := modelstesting.GenerateUser("alice", 0)
	bob := modelstesting.GenerateUser("bob", 0)
	bob.PersonalEmoji = "🐻"
	market := modelstesting.GenerateMarket(3, "alice")
	for _, row := range []any{&alice, &bob, &market} {
		if err := db.Create(row).Error; err != nil {
			t.Fatal(err)
		}
	}
	svc := NewService(db)
	cs := comments.NewService(db, svc)
	target := models.CommentTargetMarket

	root, _ := cs.Create(target, 3, nil, "alice", "root")
	if _, err := cs.Create(target, 3, &root.ID, "alice", "self reply"); err != nil {
		t.Fatal(err)
	}
	if n, _ := svc.UnreadCount("alice"); n != 0 {
		t.Fatalf("self reply notified: %d", n)
	}
	reply, _ := cs.Create(target, 3, &root.ID, "bob", "nice point")
	if _, err := cs.Create(target, 3, &reply.ID, "alice", "thanks"); err != nil {
		t.Fatal(err)
	}

	list, err := svc.List("alice")
	if err != nil || len(list) != 1 {
		t.Fatalf("alice list: %+v %v", list, err)
	}
	n := list[0]
	if n.Kind != models.NotificationCommentReply || n.ActorDisplayName != bob.DisplayName || n.ActorEmoji != "🐻" ||
		n.TargetTitle != "Test Market" || n.CommentID != reply.ID || n.Excerpt != "nice point" || n.Read {
		t.Fatalf("unexpected notification: %+v", n)
	}
	if c, _ := svc.UnreadCount("bob"); c != 1 {
		t.Fatalf("bob should have alice's reply: %d", c)
	}

	if err := svc.MarkRead("bob", n.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("marking someone else's notification: got %v", err)
	}
	if err := svc.MarkRead("alice", n.ID); err != nil {
		t.Fatal(err)
	}
	if err := svc.MarkRead("alice", n.ID); err != nil {
		t.Fatalf("marking twice should be fine: %v", err)
	}
	if c, _ := svc.UnreadCount("alice"); c != 0 {
		t.Fatalf("after mark read: %d", c)
	}
	if err := svc.MarkAllRead("bob"); err != nil {
		t.Fatal(err)
	}
	if c, _ := svc.UnreadCount("bob"); c != 0 {
		t.Fatalf("after mark all: %d", c)
	}

	if _, err := cs.Delete(reply.ID, "bob"); err != nil {
		t.Fatal(err)
	}
	if list, _ = svc.List("alice"); list[0].Excerpt != "" {
		t.Fatalf("deleted reply should not leak its text: %+v", list[0])
	}
}

func TestMarketResolvedNotifiesEachBettorOnce(t *testing.T) {
	db := modelstesting.NewFakeDB(t)
	steward := modelstesting.GenerateUser("steward", 0)
	alice := modelstesting.GenerateUser("alice", 0)
	bob := modelstesting.GenerateUser("bob", 0)
	carol := modelstesting.GenerateUser("carol", 0)
	single := modelstesting.GenerateMarket(1, "steward")
	single.ResolutionResult = "YES"
	single.YesLabel = "Rain"
	childA := modelstesting.GenerateMarket(2, "steward")
	childB := modelstesting.GenerateMarket(3, "steward")
	group := models.MarketGroup{ID: 9, QuestionTitle: "Who wins?", Description: "d", CreatorUsername: "steward"}
	rows := []any{&steward, &alice, &bob, &carol, &single, &childA, &childB, &group,
		&models.MarketGroupMember{GroupID: 9, MarketID: 2, AnswerLabel: "A", DisplayOrder: 0},
		&models.MarketGroupMember{GroupID: 9, MarketID: 3, AnswerLabel: "B", DisplayOrder: 1}}
	for _, bet := range []models.Bet{
		modelstesting.GenerateBet(10, "YES", "alice", 1, 0),
		modelstesting.GenerateBet(5, "NO", "alice", 1, 0), // second bet, still one notification
		modelstesting.GenerateBet(10, "NO", "bob", 1, 0),
		modelstesting.GenerateBet(10, "YES", "steward", 1, 0), // the resolver is not notified
		modelstesting.GenerateBet(10, "YES", "bob", 2, 0),
		modelstesting.GenerateBet(10, "YES", "bob", 3, 0), // both answers, still one notification
		modelstesting.GenerateBet(10, "NO", "carol", 3, 0),
	} {
		rows = append(rows, &bet)
	}
	for _, row := range rows {
		if err := db.Create(row).Error; err != nil {
			t.Fatal(err)
		}
	}
	svc := NewService(db)

	if err := svc.NotifyMarketResolved(1, "steward"); err != nil {
		t.Fatal(err)
	}
	if err := svc.NotifyMarketGroupResolved(9, "steward"); err != nil {
		t.Fatal(err)
	}

	counts := map[string]int64{}
	for _, u := range []string{"alice", "bob", "carol", "steward"} {
		counts[u], _ = svc.UnreadCount(u)
	}
	if counts["alice"] != 1 || counts["bob"] != 2 || counts["carol"] != 1 || counts["steward"] != 0 {
		t.Fatalf("unexpected unread counts: %v", counts)
	}

	list, err := svc.List("bob")
	if err != nil {
		t.Fatal(err)
	}
	byTarget := map[string]Notification{}
	for _, n := range list {
		byTarget[n.TargetType] = n
	}
	if m := byTarget[models.CommentTargetMarket]; m.Kind != models.NotificationMarketResolved || m.TargetTitle != "Test Market" || m.Outcome != "Rain" {
		t.Fatalf("market notification: %+v", m)
	}
	if g := byTarget[models.CommentTargetGroup]; g.TargetID != 9 || g.TargetTitle != "Who wins?" || g.Outcome != "" {
		t.Fatalf("group notification: %+v", g)
	}
}

func TestPushMessageText(t *testing.T) {
	reply := pushMessage(Notification{ID: 7, Kind: models.NotificationCommentReply, ActorUsername: "guest0001", ActorDisplayName: "Ziggy",
		TargetType: models.CommentTargetGroup, TargetID: 4, TargetTitle: "Who wins?", CommentID: 9, Excerpt: "no way"})
	if reply.Title != "Ziggy replied to your comment" || reply.Body != "On “Who wins?”: “no way”" || reply.URL != "/markets/group/4#comment-9" || reply.Tag != "notification-7" {
		t.Fatalf("reply: %+v", reply)
	}
	resolved := pushMessage(Notification{Kind: models.NotificationMarketResolved, TargetType: models.CommentTargetMarket, TargetID: 3, TargetTitle: "Rain?", Outcome: "Yes"})
	if resolved.Body != "“Rain?” resolved as Yes. See how your bets did." || resolved.URL != "/markets/3" {
		t.Fatalf("resolved: %+v", resolved)
	}
}
