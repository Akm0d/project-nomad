package main

import (
	"fmt"
	"github.com/maximhq/bifrost/core/schemas"
	"os"
	"plugin"
)

func main() {
	p, err := plugin.Open(os.Args[1])
	if err != nil {
		panic(err)
	}
	fn, err := p.Lookup("HTTPTransportPreHook")
	if err != nil {
		panic(err)
	}
	if _, ok := fn.(func(*schemas.BifrostContext, *schemas.HTTPRequest) (*schemas.HTTPResponse, error)); !ok {
		panic("incompatible HTTP transport hook")
	}
	for _, name := range []string{"GetName", "Init", "Cleanup"} {
		if _, err = p.Lookup(name); err != nil {
			panic(err)
		}
	}
	fmt.Println("Native plugin loaded with matching Bifrost transport schema")
}
