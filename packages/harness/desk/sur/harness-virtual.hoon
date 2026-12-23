::  The local, typed hand boundary for a planet operating virtual moons.
|%
+$  input
  $:  moon=@p  actor=@p  event=@t  thread=@t  text=@t
  ==
+$  publication
  $:  moon=@p  effect=@uv  thread=@t  text=@t
  ==
+$  action
  $%  [%register moon=@p nickname=@t model=@t persona=@t]
      [%retire moon=@p]
      [%input =input]
      [%reaction target=@t =input]
      [%receipt moon=@p effect=@uv ok=? external=@t]
  ==
--
