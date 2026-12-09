// Package webpush delivers in-app notifications to subscribed browsers as Web Push messages.
package webpush

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"socialpredict/logger"
	"socialpredict/models"

	wp "github.com/SherClockHolmes/webpush-go"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const (
	workers = 8
	ttl     = 24 * 60 * 60 // seconds a push service keeps a message for an offline device
)

var ErrInvalidSubscription = errors.New("invalid push subscription")

// The server POSTs to subscription endpoints, so only known browser push services are
// accepted; anything else could point the server at internal hosts.
var pushHostSuffixes = []string{
	"fcm.googleapis.com", "android.googleapis.com", // Chrome, Android
	"push.services.mozilla.com", // Firefox
	"push.apple.com",            // Safari, iOS Home Screen apps
	"notify.windows.com",        // Edge
}

type Subscription struct {
	Endpoint string `json:"endpoint"`
	Keys     struct {
		P256dh string `json:"p256dh"`
		Auth   string `json:"auth"`
	} `json:"keys"`
}

// Message is one payload for every browser a user has subscribed.
type Message struct {
	Username string
	Payload  []byte
}

type Service struct {
	db      *gorm.DB
	subject string
	client  *http.Client

	mu   sync.Mutex
	keys *models.WebPushKeys
}

// NewService takes the VAPID subject: an https URL or e-mail where push services can reach the operator.
func NewService(db *gorm.DB, subject string) *Service {
	client := &http.Client{
		Timeout:       10 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	return &Service{db: db, subject: subject, client: client}
}

// PublicKey is the VAPID public key browsers subscribe with.
func (s *Service) PublicKey() (string, error) {
	keys, err := s.loadKeys()
	if err != nil {
		return "", err
	}
	return keys.PublicKey, nil
}

func (s *Service) loadKeys() (*models.WebPushKeys, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.keys != nil {
		return s.keys, nil
	}
	var keys models.WebPushKeys
	err := s.db.First(&keys, 1).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		private, public, genErr := wp.GenerateVAPIDKeys()
		if genErr != nil {
			return nil, genErr
		}
		// DoNothing then re-read: if another process created the row first, use its keys.
		if err := s.db.Clauses(clause.OnConflict{DoNothing: true}).Create(&models.WebPushKeys{ID: 1, PublicKey: public, PrivateKey: private}).Error; err != nil {
			return nil, err
		}
		err = s.db.First(&keys, 1).Error
	}
	if err != nil {
		return nil, err
	}
	s.keys = &keys
	return s.keys, nil
}

// Subscribe stores a browser's subscription for a user.
func (s *Service) Subscribe(username string, sub Subscription) error {
	if !validSubscription(sub) {
		return ErrInvalidSubscription
	}
	row := models.PushSubscription{Username: username, Endpoint: sub.Endpoint, P256dh: sub.Keys.P256dh, Auth: sub.Keys.Auth}
	return s.db.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "endpoint"}},
		DoUpdates: clause.AssignmentColumns([]string{"username", "p256dh", "auth"}),
	}).Create(&row).Error
}

// Unsubscribe removes a user's subscription for one browser.
func (s *Service) Unsubscribe(username, endpoint string) error {
	return s.db.Where("username = ? AND endpoint = ?", username, endpoint).Delete(&models.PushSubscription{}).Error
}

// IsSubscribed reports whether this browser's endpoint is subscribed for the user.
func (s *Service) IsSubscribed(username, endpoint string) (bool, error) {
	var count int64
	err := s.db.Model(&models.PushSubscription{}).Where("username = ? AND endpoint = ?", username, endpoint).Count(&count).Error
	return count > 0, err
}

// Deliver sends each message to all of its user's browsers. It blocks until done, so callers
// run it in the background. Failures are logged; expired subscriptions are removed.
func (s *Service) Deliver(msgs []Message) {
	if len(msgs) == 0 {
		return
	}
	keys, err := s.loadKeys()
	if err != nil {
		logger.LogError("WebPush", "keys", err)
		return
	}
	payloads := map[string][][]byte{}
	usernames := make([]string, 0, len(msgs))
	for _, m := range msgs {
		if _, seen := payloads[m.Username]; !seen {
			usernames = append(usernames, m.Username)
		}
		payloads[m.Username] = append(payloads[m.Username], m.Payload)
	}
	var subs []models.PushSubscription
	if err := s.db.Where("username IN ?", usernames).Find(&subs).Error; err != nil {
		logger.LogError("WebPush", "subscriptions", err)
		return
	}

	type job struct {
		sub     models.PushSubscription
		payload []byte
	}
	jobs := make(chan job)
	var wg sync.WaitGroup
	for range workers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := range jobs {
				s.send(keys, j.sub, j.payload)
			}
		}()
	}
	for _, sub := range subs {
		for _, p := range payloads[sub.Username] {
			jobs <- job{sub, p}
		}
	}
	close(jobs)
	wg.Wait()
}

func (s *Service) send(keys *models.WebPushKeys, sub models.PushSubscription, payload []byte) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	target := &wp.Subscription{Endpoint: sub.Endpoint, Keys: wp.Keys{P256dh: sub.P256dh, Auth: sub.Auth}}
	resp, err := wp.SendNotificationWithContext(ctx, payload, target, &wp.Options{
		HTTPClient: s.client, Subscriber: s.subject, TTL: ttl, Urgency: wp.UrgencyNormal,
		VAPIDPublicKey: keys.PublicKey, VAPIDPrivateKey: keys.PrivateKey,
	})
	if err != nil {
		logger.LogError("WebPush", "send", err)
		return
	}
	defer resp.Body.Close()
	switch {
	case resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusGone:
		// The browser unsubscribed or the subscription expired.
		if err := s.db.Delete(&models.PushSubscription{}, sub.ID).Error; err != nil {
			logger.LogError("WebPush", "cleanup", err)
		}
	case resp.StatusCode >= 300:
		logger.LogError("WebPush", "send", errors.New("push service answered "+resp.Status))
	}
}

func validSubscription(sub Subscription) bool {
	if len(sub.Endpoint) > 2048 || sub.Keys.P256dh == "" || len(sub.Keys.P256dh) > 256 || sub.Keys.Auth == "" || len(sub.Keys.Auth) > 64 {
		return false
	}
	u, err := url.Parse(sub.Endpoint)
	if err != nil || u.Scheme != "https" || u.User != nil || u.Port() != "" {
		return false
	}
	host := strings.ToLower(u.Hostname())
	for _, suffix := range pushHostSuffixes {
		if host == suffix || strings.HasSuffix(host, "."+suffix) {
			return true
		}
	}
	return false
}
