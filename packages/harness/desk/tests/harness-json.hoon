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
--
