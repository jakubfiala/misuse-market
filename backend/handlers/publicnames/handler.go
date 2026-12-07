// Package publicnames resolves usernames to the names shown in the UI, in bulk.
package publicnames

import (
	"net/http"
	"strings"

	"socialpredict/handlers"
	"socialpredict/logger"
	"socialpredict/models"

	"gorm.io/gorm"
)

const MaxUsernames = 200

// PublicName is what the UI shows for a user instead of their username (a login name).
type PublicName struct {
	DisplayName   string `json:"displayName"`
	PersonalEmoji string `json:"personalEmoji"`
}

// Handler serves GET /v0/users/public-names?usernames=a,b: display name and emoji per
// username, so lists that only carry usernames (trades, leaderboards) need one request.
// Unknown usernames are left out.
func Handler(db *gorm.DB) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		usernames := []string{}
		for _, u := range strings.Split(r.URL.Query().Get("usernames"), ",") {
			if u = strings.TrimSpace(u); u != "" && len(u) <= 64 {
				usernames = append(usernames, u)
			}
		}
		if len(usernames) > MaxUsernames {
			_ = handlers.WriteFailure(w, http.StatusBadRequest, handlers.ReasonValidationFailed)
			return
		}
		out := map[string]PublicName{}
		if len(usernames) > 0 {
			var users []models.User
			if err := db.Select("username", "display_name", "personal_emoji").Where("username IN ?", usernames).Find(&users).Error; err != nil {
				logger.LogError("PublicNames", "Handler", err)
				_ = handlers.WriteFailure(w, http.StatusInternalServerError, handlers.ReasonInternalError)
				return
			}
			for _, u := range users {
				out[u.Username] = PublicName{DisplayName: u.DisplayName, PersonalEmoji: u.PersonalEmoji}
			}
		}
		_ = handlers.WriteResult(w, http.StatusOK, out)
	})
}
