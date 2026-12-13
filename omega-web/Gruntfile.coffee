{execSync} = require('child_process')
fs = require('fs')
path = require('path')

module.exports = (grunt) ->
  require('load-grunt-config')(grunt)

  grunt.registerTask 'clean_build', 'Remove stale omega-web/build directory', ->
    buildDir = path.join(__dirname, 'build')
    if fs.existsSync(buildDir)
      fs.rmSync(buildDir, {recursive: true, force: true})

  grunt.registerTask 'vite_build', 'Build React frontend with Vite', ->
    execSync('npm run build', {cwd: __dirname, stdio: 'inherit'})

  grunt.registerTask 'vitest_run', 'Run Vitest suite', ->
    execSync('npm test', {cwd: __dirname, stdio: 'inherit'})
