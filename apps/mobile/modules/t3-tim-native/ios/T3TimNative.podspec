Pod::Spec.new do |s|
  s.name           = 'T3TimNative'
  s.version        = '1.0.0'
  s.summary        = "Tim's build: T3Pad's native layer for T3 Code mobile."
  s.description    = "Alerts, clears and badge from T3Pad's push watcher. Acts only when Info.plist T3TimBuild is true."
  s.author         = 'respireGAMES'
  s.homepage       = 'https://t3tools.com'
  s.platforms      = {
    :ios => '18.0',
  }
  s.source         = { :path => '.' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }
  s.source_files = '**/*.swift'
end
