Pod::Spec.new do |s|
  s.name           = 'TlonHoldMenu'
  s.version        = '1.0.0'
  s.summary        = 'The system context menu for any view'
  s.description    = 'Wraps a view in UIKit’s context menu interaction and reports the item picked.'
  s.author         = 'Tlon'
  s.homepage       = 'https://tlon.io'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
