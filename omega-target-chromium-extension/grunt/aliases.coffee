module.exports =
  default: [
    'coffeelint'
    'clean_build'
    'browserify'
    'coffee'
    'copy'
    'po2crx'
  ]
  test: ['mochaTest']
  release: ['manifest', 'package_release']
