fs = require('fs')
path = require('path')
{execFileSync} = require('child_process')

module.exports = (grunt) ->
  require('load-grunt-config')(grunt)
  require('./grunt-po2crx')(grunt)

  grunt.registerTask 'clean_build', ->
    buildDir = path.resolve(__dirname, 'build')
    if fs.existsSync(buildDir)
      fs.rmSync(buildDir, {recursive: true, force: true})

  grunt.registerTask 'manifest', ->
    manifest = grunt.file.readJSON('overlay/manifest.json')
    manifest.permissions = manifest.permissions.filter (p) -> p != 'downloads'
    grunt.file.write('tmp/chromium/manifest.json', JSON.stringify(manifest))
    manifest = grunt.file.readJSON('overlay/manifest-firefox.json')
    manifest.permissions = manifest.permissions.filter (p) -> p != 'downloads'
    grunt.file.write('tmp/firefox/manifest.json', JSON.stringify(manifest))

  grunt.registerTask 'package_release', ->
    distDir = path.resolve(__dirname, '../dist')
    buildDir = path.resolve(__dirname, 'build')
    fs.mkdirSync(distDir, {recursive: true})
    for target in ['chromium', 'firefox']
      archive = path.join(distDir, "#{target}-release.zip")
      fs.rmSync(archive, {force: true})
      execFileSync('zip', [
        '-r', '-q', archive, '.',
        '-x', 'manifest.json', 'manifest-firefox.json'
      ], {cwd: buildDir, stdio: 'inherit'})
      manifestPath = path.resolve(__dirname, 'tmp', target, 'manifest.json')
      execFileSync('zip', ['-q', '-j', archive, manifestPath], {
        stdio: 'inherit'
      })
      grunt.log.ok("Created #{archive}")
