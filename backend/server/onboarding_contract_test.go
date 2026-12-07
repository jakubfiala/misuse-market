package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"socialpredict/handlers/onboarding"
	"socialpredict/models"
	"socialpredict/models/modelstesting"
)

func TestOnboardingCardClaimCreatesAndLogsInGuestOnce(t *testing.T) {
	t.Setenv("JWT_SIGNING_KEY", "test-secret-key")
	db := modelstesting.NewFakeDB(t)
	seedServerTestData(t, db)
	handler := buildTestHandler(t, db)

	cards, err := onboarding.NewService(db, nil).Generate(2)
	if err != nil || len(cards) != 2 || cards[0].Username != "guest0001" || cards[1].Username != "guest0002" {
		t.Fatalf("generate: %+v %v", cards, err)
	}
	if cards[0].Code == cards[1].Code || len(cards[0].Code) < 20 {
		t.Fatalf("codes should be long and unique: %+v", cards)
	}

	n := 0
	call := func(method, path, token, body string) (int, map[string]any) {
		n++
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.RemoteAddr = fmt.Sprintf("198.51.100.%d:1234", n) // keep the shared rate limiter out of the way
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		var out map[string]any
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		return rec.Code, out
	}
	claim := func(code, name, password string) (int, map[string]any) {
		return call(http.MethodPost, "/v0/onboarding/claim", "", fmt.Sprintf(`{"code":%q,"displayName":%q,"personalEmoji":"🦄","password":%q}`, code, name, password))
	}
	code := cards[0].Code

	if status, _ := call(http.MethodPost, "/v0/onboarding/status", "", `{"code":"nope"}`); status != http.StatusNotFound {
		t.Fatalf("unknown code: %d", status)
	}
	status, body := call(http.MethodPost, "/v0/onboarding/status", "", fmt.Sprintf(`{"code":" %s "}`, strings.ToUpper(code)))
	if result, _ := body["result"].(map[string]any); status != http.StatusOK || result["username"] != "guest0001" || result["claimed"] != false {
		t.Fatalf("status (typed by hand): %d %v", status, body)
	}

	if status, body := claim(code, "Nick", "short"); status != http.StatusBadRequest || body["details"].(map[string]any)["field"] != "password" ||
		!strings.HasPrefix(body["message"].(string), "password must be between") {
		t.Fatalf("weak password: %d %v", status, body)
	}
	var creator models.User
	db.Where("username = ?", "creator").First(&creator)
	// Taken names are taken regardless of case, so nobody can pose as someone else.
	if status, body := claim(code, strings.ToUpper(creator.DisplayName), "Secret123"); status != http.StatusBadRequest || body["details"].(map[string]any)["field"] != "displayName" {
		t.Fatalf("taken nickname in other case: %d %v", status, body)
	}
	nickname := func(name string) map[string]any {
		status, body := call(http.MethodPost, "/v0/onboarding/nickname", "", fmt.Sprintf(`{"displayName":%q}`, name))
		result, _ := body["result"].(map[string]any)
		if status != http.StatusOK || result == nil {
			t.Fatalf("nickname check %q: %d %v", name, status, body)
		}
		return result
	}
	if r := nickname(strings.ToLower(creator.DisplayName)); r["available"] != false || r["message"] != "That nickname is already taken." {
		t.Fatalf("live check, taken: %v", r)
	}
	if r := nickname("   "); r["available"] != false || r["message"] == "" {
		t.Fatalf("live check, blank: %v", r)
	}
	if r := nickname("Lucky Duck"); r["available"] != true {
		t.Fatalf("live check, free: %v", r)
	}

	status, body = claim(code, "Lucky Duck", "Secret123")
	result, _ := body["result"].(map[string]any)
	token, _ := result["token"].(string)
	if status != http.StatusCreated || token == "" || result["username"] != "guest0001" || result["mustChangePassword"] != false {
		t.Fatalf("claim: %d %v", status, body)
	}
	var guest models.User
	if err := db.Where("username = ?", "guest0001").First(&guest).Error; err != nil {
		t.Fatal(err)
	}
	if guest.DisplayName != "Lucky Duck" || guest.PersonalEmoji != "🦄" || guest.Email != "guest0001@guests.invalid" || guest.InitialAccountBalance != onboarding.GuestStartingBalance || guest.AccountBalance != onboarding.GuestStartingBalance || guest.MustChangePassword {
		t.Fatalf("guest profile: %+v", guest.PublicUser)
	}
	if status, _ := call(http.MethodGet, "/v0/privateprofile", token, ""); status != http.StatusOK {
		t.Fatalf("issued token should work: %d", status)
	}
	if status, body := call(http.MethodPost, "/v0/login", "", `{"username":"guest0001","password":"Secret123"}`); status != http.StatusOK {
		t.Fatalf("guest should be able to log in with the chosen password: %d %v", status, body)
	}

	status, body = call(http.MethodGet, "/v0/users/public-names?usernames=guest0001,creator,nobody", "", "")
	names, _ := body["result"].(map[string]any)
	if status != http.StatusOK || len(names) != 2 || names["guest0001"].(map[string]any)["displayName"] != "Lucky Duck" || names["guest0001"].(map[string]any)["personalEmoji"] != "🦄" {
		t.Fatalf("public names: %d %v", status, body)
	}

	if status, _ := claim(code, "Another", "Secret123"); status != http.StatusConflict {
		t.Fatalf("second claim: %d", status)
	}
	status, body = call(http.MethodPost, "/v0/onboarding/status", "", fmt.Sprintf(`{"code":%q}`, code))
	if result, _ := body["result"].(map[string]any); status != http.StatusOK || result["claimed"] != true {
		t.Fatalf("status after claim: %d %v", status, body)
	}

	if status, _ := call(http.MethodPost, "/v0/admin/onboarding-codes", "", `{"count":5}`); status != http.StatusUnauthorized {
		t.Fatalf("generation must be admin-only: %d", status)
	}
	// A later batch continues numbering after existing cards and users.
	more, err := onboarding.NewService(db, nil).Generate(1)
	if err != nil || more[0].Username != "guest0003" {
		t.Fatalf("next batch: %+v %v", more, err)
	}
}
