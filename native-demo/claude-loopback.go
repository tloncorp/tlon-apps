// A private inference endpoint *inside* the fake container. The Mac opens
// no port. The lifetime of the listener is exactly the docker exec stream.
// No Claude credentials, chat API or ship login live in this process.
package main

import (
	"bytes"
	"context"
	"crypto/subtle"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"sync"
	"time"
)

const (
	address   = "127.0.0.1:12924"
	workers   = 3 // Match the Claude process pool.
	queueSize = 12
	totalTime = 145 * time.Second
	// A seven-bot room can require three waves of work. Keep at least
	// 55 seconds for inference and delivery within the original deadline.
	maxWait = totalTime - 55*time.Second
)

type frame struct {
	ID      uint64
	Data    json.RawMessage
	Seconds int `json:",omitempty"`
}
type relay struct {
	auth    []byte
	models  json.RawMessage
	output  *json.Encoder
	write   sync.Mutex
	mu      sync.Mutex
	next    uint64
	active  map[uint64]chan frame
	slots   chan struct{}
	waiters chan struct{}
	wait    time.Duration
}

func newRelay(key string, models json.RawMessage, out io.Writer) *relay {
	return &relay{
		auth: []byte("Bearer " + key), models: models, output: json.NewEncoder(out),
		active: make(map[uint64]chan frame), slots: make(chan struct{}, workers),
		waiters: make(chan struct{}, queueSize), wait: maxWait,
	}
}

// Hold bursts from a single @all here, where Iris can still cancel the
// request. Never put a backlog of private prompts in the CLI process pool.
func (s *relay) acquire(ctx context.Context) bool {
	select {
	case s.slots <- struct{}{}:
		return true
	default:
	}
	select {
	case s.waiters <- struct{}{}:
		defer func() { <-s.waiters }()
	default:
		return false
	}
	timer := time.NewTimer(s.wait)
	defer timer.Stop()
	select {
	case s.slots <- struct{}{}:
		return true
	case <-ctx.Done():
	case <-timer.C:
	}
	return false
}

func (s *relay) answer(m frame) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if dst, ok := s.active[m.ID]; ok {
		delete(s.active, m.ID)
		// A disconnected caller does not free a still-running CLI worker.
		<-s.slots
		dst <- m
	}
}
func (s *relay) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Connection", "close")
	fail := func(code int) {
		w.WriteHeader(code)
		io.WriteString(w, `{"error":{"message":"Local inference unavailable"}}`)
	}
	if req.Host != address || req.Header.Get("Origin") != "" || req.URL.RawQuery != "" ||
		subtle.ConstantTimeCompare([]byte(req.Header.Get("Authorization")), s.auth) != 1 {
		fail(403)
		return
	}
	if req.Method == "GET" && req.URL.Path == "/v1/models" {
		w.Write(s.models)
		return
	}
	if req.Method != "POST" || req.URL.Path != "/v1/chat/completions" {
		fail(404)
		return
	}
	b, err := io.ReadAll(http.MaxBytesReader(w, req.Body, 2<<20))
	if err != nil || len(b) == 0 || !json.Valid(b) {
		fail(400)
		return
	}
	ctx, cancel := context.WithTimeout(req.Context(), totalTime)
	defer cancel()
	if !s.acquire(ctx) {
		// Local pressure is transient. A 429 would blame the owner's account.
		fail(http.StatusServiceUnavailable)
		return
	}
	s.write.Lock()
	deadline, _ := ctx.Deadline()
	seconds := int(time.Until(deadline) / time.Second)
	if ctx.Err() != nil || seconds <= 0 {
		s.write.Unlock()
		<-s.slots
		fail(504)
		return
	}
	s.mu.Lock()
	s.next++
	id := s.next
	done := make(chan frame, 1)
	s.active[id] = done
	s.mu.Unlock()
	err = s.output.Encode(frame{ID: id, Data: b, Seconds: seconds})
	s.write.Unlock()
	if err != nil {
		s.answer(frame{ID: id})
		fail(503)
		return
	}
	select {
	case <-ctx.Done():
		fail(504)
	case m := <-done:
		if len(m.Data) == 0 || bytes.Equal(m.Data, []byte("null")) {
			fail(503)
			return
		}
		w.Write(m.Data)
	}
}
func main() {
	var init struct {
		Key    string
		Models json.RawMessage
	}
	input := json.NewDecoder(os.Stdin)
	if input.Decode(&init) != nil || len(init.Key) != 75 || len(init.Models) == 0 {
		os.Exit(2)
	}
	socket, err := net.Listen("tcp4", address)
	if err != nil {
		os.Exit(3)
	}
	r := newRelay(init.Key, init.Models, os.Stdout)
	srv := &http.Server{Handler: r, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 155 * time.Second, MaxHeaderBytes: 16384}
	fmt.Println("ready")
	go func() {
		for {
			var m frame
			if input.Decode(&m) != nil {
				os.Exit(0)
			}
			r.answer(m)
		}
	}()
	if err := srv.Serve(socket); err != nil {
		os.Exit(4)
	}
}
