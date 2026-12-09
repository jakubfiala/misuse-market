package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"socialpredict/handlers"
	"socialpredict/handlers/authhttp"
	"socialpredict/handlers/stafftags"
	dusers "socialpredict/internal/domain/users"
	authsvc "socialpredict/internal/service/auth"
	"socialpredict/logger"
	"socialpredict/models"

	"github.com/gorilla/mux"
)

type Handler struct {
	svc  *stafftags.Service
	auth authsvc.Authenticator
}

func NewHandler(svc *stafftags.Service, auth authsvc.Authenticator) *Handler {
	return &Handler{svc: svc, auth: auth}
}

type tagsBody struct {
	Tags []string `json:"tags"`
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.staff(w, r); !ok {
		return
	}
	tags, err := h.svc.All()
	if err != nil {
		writeInternal(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, tags)
}

func (h *Handler) Board(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.staff(w, r); !ok {
		return
	}
	items, err := h.svc.Board(r.Context(), mux.Vars(r)["tag"])
	if err != nil {
		writeInternal(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, items)
}

func (h *Handler) GetMarket(w http.ResponseWriter, r *http.Request) { h.get(w, r, models.CommentTargetMarket) }
func (h *Handler) GetGroup(w http.ResponseWriter, r *http.Request)  { h.get(w, r, models.CommentTargetGroup) }
func (h *Handler) SetMarket(w http.ResponseWriter, r *http.Request) { h.set(w, r, models.CommentTargetMarket) }
func (h *Handler) SetGroup(w http.ResponseWriter, r *http.Request)  { h.set(w, r, models.CommentTargetGroup) }

func (h *Handler) get(w http.ResponseWriter, r *http.Request, targetType string) {
	if _, ok := h.staff(w, r); !ok {
		return
	}
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	tags, err := h.svc.ForTarget(targetType, id)
	if err != nil {
		writeInternal(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, tagsBody{Tags: tags})
}

func (h *Handler) set(w http.ResponseWriter, r *http.Request, targetType string) {
	user, ok := h.staff(w, r)
	if !ok {
		return
	}
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var in tagsBody
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10)).Decode(&in); err != nil {
		_ = handlers.WriteFailure(w, http.StatusBadRequest, handlers.ReasonInvalidRequest)
		return
	}
	tags, err := h.svc.Set(targetType, id, in.Tags, user.Username)
	var invalid *stafftags.InvalidTagError
	switch {
	case errors.As(err, &invalid):
		_ = handlers.WriteFailureWithDetails(w, http.StatusBadRequest, handlers.ReasonValidationFailed, invalid.Message, nil)
	case errors.Is(err, stafftags.ErrNotFound):
		_ = handlers.WriteFailure(w, http.StatusNotFound, handlers.ReasonNotFound)
	case err != nil:
		writeInternal(w, err)
	default:
		_ = handlers.WriteResult(w, http.StatusOK, tagsBody{Tags: tags})
	}
}

// staff admits admins and active moderators.
func (h *Handler) staff(w http.ResponseWriter, r *http.Request) (*dusers.User, bool) {
	user, authErr := h.auth.CurrentUser(r)
	if authErr != nil {
		_ = authhttp.WriteFailure(w, authErr)
		return nil, false
	}
	if dusers.NormalizeUserType(user.UserType) != dusers.UserTypeAdmin && !user.IsActiveModerator() {
		_ = handlers.WriteFailure(w, http.StatusForbidden, handlers.ReasonAuthorizationDenied)
		return nil, false
	}
	return user, true
}

func pathID(w http.ResponseWriter, r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(mux.Vars(r)["id"], 10, 64)
	if err != nil || id <= 0 {
		_ = handlers.WriteFailure(w, http.StatusBadRequest, handlers.ReasonInvalidRequest)
		return 0, false
	}
	return id, true
}

func writeInternal(w http.ResponseWriter, err error) {
	logger.LogError("StaffTags", "handler", err)
	_ = handlers.WriteFailure(w, http.StatusInternalServerError, handlers.ReasonInternalError)
}
