package http

import (
	"encoding/json"
	"errors"
	"net/http"

	"socialpredict/handlers"
	"socialpredict/handlers/authhttp"
	"socialpredict/handlers/webpush"
	authsvc "socialpredict/internal/service/auth"
	"socialpredict/logger"
)

type Handler struct {
	svc  *webpush.Service
	auth authsvc.Authenticator
}

func NewHandler(svc *webpush.Service, auth authsvc.Authenticator) *Handler {
	return &Handler{svc: svc, auth: auth}
}

type publicKeyResponse struct {
	PublicKey string `json:"publicKey"`
}

type endpointReq struct {
	Endpoint string `json:"endpoint"`
}

type subscribedResponse struct {
	Subscribed bool `json:"subscribed"`
}

func (h *Handler) PublicKey(w http.ResponseWriter, r *http.Request) {
	key, err := h.svc.PublicKey()
	if err != nil {
		writeInternal(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, publicKeyResponse{PublicKey: key})
}

func (h *Handler) Subscribe(w http.ResponseWriter, r *http.Request) {
	user, authErr := h.auth.CurrentUser(r)
	if authErr != nil {
		_ = authhttp.WriteFailure(w, authErr)
		return
	}
	var sub webpush.Subscription
	if !decode(w, r, &sub) {
		return
	}
	if err := h.svc.Subscribe(user.Username, sub); err != nil {
		if errors.Is(err, webpush.ErrInvalidSubscription) {
			_ = handlers.WriteFailure(w, http.StatusBadRequest, handlers.ReasonValidationFailed)
			return
		}
		writeInternal(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, subscribedResponse{Subscribed: true})
}

func (h *Handler) Unsubscribe(w http.ResponseWriter, r *http.Request) {
	user, authErr := h.auth.CurrentUser(r)
	if authErr != nil {
		_ = authhttp.WriteFailure(w, authErr)
		return
	}
	var in endpointReq
	if !decode(w, r, &in) {
		return
	}
	if err := h.svc.Unsubscribe(user.Username, in.Endpoint); err != nil {
		writeInternal(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, subscribedResponse{Subscribed: false})
}

// Status tells a browser whether its subscription belongs to the current user, e.g. after
// someone else logged in on the same browser.
func (h *Handler) Status(w http.ResponseWriter, r *http.Request) {
	user, authErr := h.auth.CurrentUser(r)
	if authErr != nil {
		_ = authhttp.WriteFailure(w, authErr)
		return
	}
	var in endpointReq
	if !decode(w, r, &in) {
		return
	}
	subscribed, err := h.svc.IsSubscribed(user.Username, in.Endpoint)
	if err != nil {
		writeInternal(w, err)
		return
	}
	_ = handlers.WriteResult(w, http.StatusOK, subscribedResponse{Subscribed: subscribed})
}

func decode(w http.ResponseWriter, r *http.Request, into any) bool {
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10)).Decode(into); err != nil {
		_ = handlers.WriteFailure(w, http.StatusBadRequest, handlers.ReasonInvalidRequest)
		return false
	}
	return true
}

func writeInternal(w http.ResponseWriter, err error) {
	logger.LogError("WebPush", "handler", err)
	_ = handlers.WriteFailure(w, http.StatusInternalServerError, handlers.ReasonInternalError)
}
