package main

import (
	"context"
	"encoding/json"
	"github.com/maximhq/bifrost/core/schemas"
	"github.com/tidwall/gjson"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func invoke(t *testing.T, path, body string) string {
	t.Helper()
	ctx, cancel := schemas.NewBifrostContextWithCancel(context.Background())
	defer cancel()
	r := &schemas.HTTPRequest{Body: []byte(body), Method: "POST", Path: path}
	if resp, err := HTTPTransportPreHook(ctx, r); resp != nil || err != nil {
		t.Fatal(err)
	}
	return string(r.Body)
}

const chat = `{"model":"basalt/example","messages":[{"role":"system","content":"rules"},{"role":"user","content":"fruit"}],"stream":true,"seed":9007199254740993}`

func TestNative(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer test" || r.URL.Path != "/api/rag/search" || r.Method != "POST" {
			t.Error("unexpected request")
		}
		var q map[string]string
		if json.NewDecoder(r.Body).Decode(&q) != nil || len(q) != 1 || q["query"] != "fruit" {
			t.Error("query leak")
		}
		_, _ = w.Write([]byte(`{"results":[{"source":"fixture.zim","text":"apple","score":0.9},{"source":"fixture.zim","text":"apple","score":0.9}]}`))
	}))
	defer server.Close()
	active.Store(&settings{"basalt/example", "test", server.URL + "/api/rag/search", server.Client()})
	defer Cleanup()
	path := "/v1/chat/completions"
	enriched := invoke(t, path, chat)
	if strings.Count(enriched, "apple") != 1 || !strings.Contains(enriched, "fixture.zim") || gjson.Get(enriched, "seed").Raw != "9007199254740993" || !gjson.Get(enriched, "stream").Bool() {
		t.Fatal(enriched)
	}
	for _, s := range []string{enriched, strings.Replace(chat, "user", "tool", 1), strings.Replace(chat, "basalt", "other", 1), "{bad"} {
		if invoke(t, path, s) != s {
			t.Fatal("unexpected change")
		}
	}
	if invoke(t, "/v1/embeddings", chat) != chat {
		t.Fatal("recursion")
	}
	for _, s := range []string{`{"model":"basalt/example","input":"fruit"}`, `{"model":"basalt/example","input":[{"role":"user","content":[{"type":"input_text","text":"fruit"},{"type":"input_image","image_url":"secret"}]}]}`} {
		if !strings.Contains(invoke(t, "/v1/responses", s), "apple") {
			t.Fatal("missing evidence")
		}
	}
}
func TestFallback(t *testing.T) {
	for _, mode := range []string{"timeout", "unavailable", "empty", "invalid"} {
		t.Run(mode, func(t *testing.T) {
			s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				switch mode {
				case "timeout":
					time.Sleep(80 * time.Millisecond)
				case "unavailable":
					w.WriteHeader(503)
				case "empty":
					_, _ = w.Write([]byte(`{"results":[]}`))
				case "invalid":
					_, _ = w.Write([]byte("{"))
				}
			}))
			defer s.Close()
			client := s.Client()
			client.Timeout = 40 * time.Millisecond
			active.Store(&settings{"basalt/example", "test", s.URL, client})
			defer Cleanup()
			if invoke(t, "/v1/chat/completions", chat) != chat {
				t.Fatal("modified request")
			}
		})
	}
}
func TestBound(t *testing.T) {
	hits := []hit{}
	for _, c := range "abcdefgh" {
		hits = append(hits, hit{Source: "manual", Text: strings.Repeat(string(c)+"💚", 1000)})
	}
	b, used := evidence(hits)
	if len(b) > 2000 || len(used) == 0 || len(used) > 5 {
		t.Fatal("budget")
	}
}
