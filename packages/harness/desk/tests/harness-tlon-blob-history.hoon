/-  s=story
/+  *test, hp=harness-tlon-history-page, att=harness-tlon-attachment
|%
++  test-voice-memo-transcript-and-file-blobs-surface-in-history-messages
  =/  voice-blob
    `'[{"type":"voicememo","version":1,"duration":12,"fileUri":"https://cdn.example/memo.m4a","transcription":"Meet at the coffee shop at three."}]'
  =/  file-blob
    `'[{"type":"file","version":1,"name":"budget.pdf","mimeType":"application/pdf","size":4096,"fileUri":"https://cdn.example/budget.pdf"}]'
  =/  voice-only
    (append-extra:hp (make-message:hp 'id-1' ~nec ~2026.10.1 ~) (heard:att voice-blob))
  =/  with-text
    (append-extra:hp (make-message:hp 'id-2' ~nec ~2026.10.1 ~[[%inline ~['See attached']]]) (heard:att file-blob))
  =/  vt=tape  (trip text.voice-only)
  =/  ft=tape  (trip text.with-text)
  ;:  weld
      (expect !>(?=(^ (find "Voice memo (12s)" vt))))
      (expect !>(?=(^ (find "Meet at the coffee shop at three." vt))))
      (expect !>(?=(^ (find "See attached" ft))))
      (expect !>(?=(^ (find "budget.pdf" ft))))
      (expect !>(?=(^ (find "application/pdf" ft))))
  ==
++  test-non-attachment-blobs-and-credentialed-urls-are-ignored
  =/  other-blob
    `'[{"type":"tlon.client","version":1,"name":"ios"},{"type":"file","version":1,"name":"secret.txt","fileUri":"https://user:pass@cdn.example/secret.txt"}]'
  =/  out=tape  (trip (heard:att other-blob))
  ;:  weld
      (expect !>(?=(^ (find "secret.txt" out))))
      (expect !>(?=(~ (find "user:pass" out))))
      (expect !>(?=(~ (find "tlon.client" out))))
  ==
--
