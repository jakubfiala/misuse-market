package http

import (
	"errors"
	"net/http"
	"strconv"

	"socialpredict/handlers"
	"socialpredict/handlers/authhttp"
	"socialpredict/handlers/notifications"
	dusers "socialpredict/internal/domain/users"
	authsvc "socialpredict/internal/service/auth"
	"socialpredict/logger"

	"github.com/gorilla/mux"
)

type Handler struct {
	svc  *notifications.Service
	auth authsvc.Authenticator
}

func NewHandler(svc *notifications.Service, auth authsvc.Authenticator) *Handler {
	return &Handler{svc: svc, auth: auth}
}

type unreadCountResponse struct {
	Count int64 `json:"count"`
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	user, ok := h.user(w, r)
	if !ok {
		return
	}
	items, err := h.svc.List(user.Username)
	if err != nil {
		writeInternal(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, items)
}

func (h *Handler) UnreadCount(w http.ResponseWriter, r *http.Request) {
	user, ok := h.user(w, r)
	if !ok {
		return
	}
	count, err := h.svc.UnreadCount(user.Username)
	if err != nil {
		writeInternal(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, unreadCountResponse{Count: count})
}

func (h *Handler) MarkRead(w http.ResponseWriter, r *http.Request) {
	user, ok := h.user(w, r)
	if !ok {
		return
	}
	id, err := strconv.ParseInt(mux.Vars(r)["id"], 10, 64)
	if err != nil || id <= 0 {
		_ = handlers.WriteFailure(w, http.StatusBadRequest, handlers.ReasonInvalidRequest)
		return
	}
	if err := h.svc.MarkRead(user.Username, id); err != nil {
		if errors.Is(err, notifications.ErrNotFound) {
			_ = handlers.WriteFailure(w, http.StatusNotFound, handlers.ReasonNotFound)
			return
		}
		writeInternal(w, err)
		return
	}
	count, err := h.svc.UnreadCount(user.Username)
	if err != nil {
		writeInternal(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, unreadCountResponse{Count: count})
}

func (h *Handler) MarkAllRead(w http.ResponseWriter, r *http.Request) {
	user, ok := h.user(w, r)
	if !ok {
		return
	}
	if err := h.svc.MarkAllRead(user.Username); err != nil {
		writeInternal(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, unreadCountResponse{Count: 0})
}

func (h *Handler) user(w http.ResponseWriter, r *http.Request) (*dusers.User, bool) {
	user, authErr := h.auth.CurrentUser(r)
	if authErr != nil {
		_ = authhttp.WriteFailure(w, authErr)
		return nil, false
	}
	return user, true
}

func writeInternal(w http.ResponseWriter, err error) {
	logger.LogError("Notifications", "handler", err)
	_ = handlers.WriteFailure(w, http.StatusInternalServerError, handlers.ReasonInternalError)
}
