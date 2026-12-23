Pod::Spec.new do |s|
  s.name           = 'TlonMessageList'
  s.version        = '1.0.0'
  s.summary        = 'Native message list for Tlon'
  s.description    = 'A natively drawn conversation list that keeps the reader in place.'
  s.author         = 'Tlon'
  s.homepage       = 'https://tlon.io'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # Rows open the same message menu as React messages.
  s.dependency 'TlonMessageContextMenu'
  # Images load through the cache expo-image keeps, so the viewer has them.
  s.dependency 'SDWebImage'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
