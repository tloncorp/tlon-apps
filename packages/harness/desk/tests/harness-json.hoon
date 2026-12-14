/+  *test, hj=harness-json
|%
++  parse
  |=  text=@t
  ^-  json
  (need (de:json:html text))
++  test-withheld-headers-give-names-at-any-depth
  ;:  weld
      %+  expect-eq
        !>  %-  parse
            '{"config":{"headers":[{"name":"a","set":true},"raw"]},"list":[{"headers":[{"name":"b","set":true}]}],"headers":"text"}'
      !>  %-  withhold-headers:hj
          %-  parse
          '{"config":{"headers":[{"name":"a","value":"v"},"raw"]},"list":[{"headers":[{"name":"b","value":"w"}]}],"headers":"text"}'
      (expect-eq !>(`json`~) !>((withhold-headers:hj ~)))
  ==
++  saved
  ^-  (unit [url=@t headers=(list [name=@t value=@t])])
  `['https://models.example.com/v1' ~[['a' '1'] ['a' '2'] ['b' '3']]]
++  test-headers-without-values-take-saved-values-in-order
  ;:  weld
      (expect-eq !>(`(unit json)``~) !>((keep-headers:hj ~ saved)))
      %+  expect-eq  !>(`(parse '{"url":"elsewhere"}'))
      !>((keep-headers:hj (parse '{"url":"elsewhere"}') ~))
    ::
      %+  expect-eq
        !>  :-  ~
            %-  parse
            '{"headers":[{"name":"a","value":"1"},"raw",{"name":7},{"name":"b","value":"new","set":true},{"name":"a","value":"2","set":true}]}'
      !>  %+  keep-headers:hj
            %-  parse
            '{"headers":[{"name":"a"},"raw",{"name":7},{"name":"b","value":"new","set":true},{"name":"a","set":true}]}'
          saved
    ::
      %+  expect-eq
        !>(`(parse '{"url":"https://models.example.com/v1","headers":[{"name":"b","value":"3"}]}'))
      !>  %+  keep-headers:hj
            (parse '{"url":"https://models.example.com/v1","headers":[{"name":"b"}]}')
          saved
    ::
      %+  expect-eq  !>(`(unit json)`~)
      !>((keep-headers:hj (parse '{"url":"https://other.example.com/v1","headers":[{"name":"b"}]}') saved))
      (expect-eq !>(`(unit json)`~) !>((keep-headers:hj (parse '{"headers":[{"name":"b"}]}') ~)))
      (expect-eq !>(`(unit json)`~) !>((keep-headers:hj (parse '{"headers":[{"name":"B"}]}') saved)))
    ::
      %+  expect-eq  !>(`(unit json)`~)
      !>((keep-headers:hj (parse '{"headers":[{"name":"a"},{"name":"a"},{"name":"a"}]}') saved))
    ::  A repeated name is kept by its place among the entries of that name.
    ::
      %+  expect-eq
        !>(`(parse '{"headers":[{"name":"a","value":"new"},{"name":"a","value":"2"}]}'))
      !>((keep-headers:hj (parse '{"headers":[{"name":"a","value":"new"},{"name":"a"}]}') saved))
    ::
      %+  expect-eq
        !>(`(parse '{"headers":[{"name":"a","value":"1"},{"name":"a","value":"new"}]}'))
      !>((keep-headers:hj (parse '{"headers":[{"name":"a"},{"name":"a","value":"new"}]}') saved))
    ::
      %+  expect-eq  !>(`(unit json)`~)
      !>  %+  keep-headers:hj
            (parse '{"headers":[{"name":"a","value":"x"},{"name":"a","value":"y"},{"name":"a"}]}')
          saved
  ==
--
