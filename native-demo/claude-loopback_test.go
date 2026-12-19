package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

type script chan frame

func (s script) Write(b []byte) (int, error) {
	var m frame
	if err := json.Unmarshal(b, &m); err != nil {
		return 0, err
	}
	s <- m
	return len(b), nil
}

func post(r *relay, ctx context.Context, body string) chan *httptest.ResponseRecorder {
	done := make(chan *httptest.ResponseRecorder, 1)
	go func() {
		w := httptest.NewRecorder()
		req := httptest.NewRequest("POST", "http://"+address+"/v1/chat/completions", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer fixture")
		r.ServeHTTP(w, req.WithContext(ctx))
		done <- w
	}()
	return done
}

func receive[T any](t *testing.T, ch <-chan T) T {
	t.Helper()
	select {
	case m := <-ch:
		return m
	case <-time.After(3 * time.Second):
		t.Fatal("timed out")
		panic("unreachable")
	}
}

func waiting(t *testing.T, r *relay, want int) {
	t.Helper()
	deadline := time.Now().Add(3 * time.Second)
	for len(r.waiters) != want {
		if time.Now().After(deadline) {
			t.Fatalf("queue length %d, want %d", len(r.waiters), want)
		}
		time.Sleep(time.Millisecond)
	}
}

func TestBurst(t *testing.T) {
	out := make(script, 7)
	r := newRelay("fixture", nil, out)
	results := make(map[string]chan *httptest.ResponseRecorder)
	for _, bot := range []string{"a", "b", "c", "d", "e", "f", "g"} {
		b := `{"actor":"` + bot + `"}`
		results[b] = post(r, context.Background(), b)
	}
	waiting(t, r, 4)
	check := func(m frame) {
		if m.Seconds < 1 || m.Seconds > 145 {
			t.Fatal("invalid CLI budget")
		}
		r.answer(m)
		r.answer(m) // duplicate must not release another worker
		key := string(m.Data)
		w := receive(t, results[key])
		if w.Code != 200 || w.Body.String() != key {
			t.Fatal("misrouted response")
		}
		delete(results, key)
	}
	first, second, third := receive(t, out), receive(t, out), receive(t, out)
	if len(out) != 0 {
		t.Fatal("dispatched more than three calls")
	}
	check(second)
	fourth := receive(t, out)
	check(first)
	check(receive(t, out))
	check(fourth)
	check(third)
	check(receive(t, out))
	check(receive(t, out))
	if len(results)+len(r.slots)+len(r.waiters) != 0 {
		t.Fatal("leftover work")
	}
}

func TestCancellation(t *testing.T) {
	out := make(script, 3)
	r := newRelay("fixture", nil, out)
	r.slots = make(chan struct{}, 1)
	ctx, cancel := context.WithCancel(context.Background())
	a := post(r, ctx, `"one"`)
	first := receive(t, out)
	q, stop := context.WithCancel(context.Background())
	b := post(r, q, `"two"`)
	waiting(t, r, 1)
	stop()
	receive(t, b)
	c := post(r, context.Background(), `"three"`)
	waiting(t, r, 1)
	cancel()
	receive(t, a)
	if len(r.slots) != 1 || len(r.waiters) != 1 || len(out) != 0 {
		t.Fatal("early slot release")
	}
	r.answer(first)
	last := receive(t, out)
	if string(last.Data) != `"three"` {
		t.Fatal("canceled turn reached inference")
	}
	r.answer(frame{ID: last.ID})
	if receive(t, c).Code != 503 || len(r.slots) != 0 {
		t.Fatal("missing provider error or slot leak")
	}
}

func TestOverload(t *testing.T) {
	out := make(script, 1)
	r := newRelay("fixture", nil, out)
	for range cap(r.slots) {
		r.slots <- struct{}{}
	}
	r.wait = time.Millisecond
	for _, full := range []bool{false, true} {
		if full {
			for range cap(r.waiters) {
				r.waiters <- struct{}{}
			}
		}
		response := receive(t, post(r, context.Background(), `"busy"`))
		if response.Code != 503 || len(out) != 0 {
			t.Fatal("failed to bound backlog")
		}
	}
}

func TestDisconnectedTransport(t *testing.T) {
	reader, writer := io.Pipe()
	reader.Close()
	defer writer.Close()
	r := newRelay("fixture", nil, writer)
	if receive(t, post(r, context.Background(), `"hello"`)).Code != 503 || len(r.slots) != 0 {
		t.Fatal("missing transport error or slot leak")
	}
}
