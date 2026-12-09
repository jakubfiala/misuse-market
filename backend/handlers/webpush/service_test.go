package webpush

import (
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"socialpredict/models"
	"socialpredict/models/modelstesting"
)

func browserKeys(t *testing.T) (p256dh, auth string) {
	t.Helper()
	key, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	secret := make([]byte, 16)
	_, _ = rand.Read(secret)
	enc := base64.RawURLEncoding
	return enc.EncodeToString(key.PublicKey().Bytes()), enc.EncodeToString(secret)
}

func TestSubscribeAcceptsOnlyPushServices(t *testing.T) {
	svc := NewService(modelstesting.NewFakeDB(t), "https://example.test")
	p256dh, auth := browserKeys(t)
	sub := func(endpoint string) Subscription {
		s := Subscription{Endpoint: endpoint}
		s.Keys.P256dh, s.Keys.Auth = p256dh, auth
		return s
	}
	for _, bad := range []string{"http://fcm.googleapis.com/x", "https://localhost/x", "https://evilfcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "https://169.254.169.254/x"} {
		if err := svc.Subscribe("alice", sub(bad)); err != ErrInvalidSubscription {
			t.Errorf("%s accepted: %v", bad, err)
		}
	}
	endpoint := "https://web.push.apple.com/abc"
	if err := svc.Subscribe("alice", sub(endpoint)); err != nil {
		t.Fatal(err)
	}
	// The same browser logging in as someone else moves the subscription.
	if err := svc.Subscribe("bob", sub(endpoint)); err != nil {
		t.Fatal(err)
	}
	if ok, _ := svc.IsSubscribed("alice", endpoint); ok {
		t.Fatal("alice still subscribed")
	}
	if ok, _ := svc.IsSubscribed("bob", endpoint); !ok {
		t.Fatal("bob not subscribed")
	}
}

func TestDeliverSendsAndDropsExpiredSubscriptions(t *testing.T) {
	db := modelstesting.NewFakeDB(t)
	var delivered atomic.Int32
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Content-Encoding") != "aes128gcm" || r.Header.Get("Authorization") == "" {
			t.Errorf("missing push headers: %v", r.Header)
		}
		if r.URL.Path == "/gone" {
			w.WriteHeader(http.StatusGone)
			return
		}
		delivered.Add(1)
		w.WriteHeader(http.StatusCreated)
	}))
	defer server.Close()

	svc := NewService(db, "https://example.test")
	svc.client = server.Client()
	for _, row := range []struct{ user, path string }{{"alice", "/a1"}, {"alice", "/gone"}, {"bob", "/b1"}} {
		p256dh, auth := browserKeys(t)
		// Inserted directly: the test server isn't an allowed push host.
		db.Create(&models.PushSubscription{Username: row.user, Endpoint: server.URL + row.path, P256dh: p256dh, Auth: auth})
	}

	svc.Deliver([]Message{{Username: "alice", Payload: []byte(`{"title":"hi"}`)}, {Username: "carol", Payload: []byte(`{}`)}})

	if got := delivered.Load(); got != 1 {
		t.Fatalf("delivered %d, want 1 (alice's live browser only)", got)
	}
	var left int64
	db.Model(&models.PushSubscription{}).Count(&left)
	if left != 2 {
		t.Fatalf("%d subscriptions left, want the expired one removed", left)
	}
	if key, err := svc.PublicKey(); err != nil || key == "" {
		t.Fatalf("public key: %q %v", key, err)
	}
}
