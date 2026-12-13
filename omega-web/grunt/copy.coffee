module.exports =
  pac:
    files:
      'build/js/omega_pac.min.js': 'node_modules/omega-pac/omega_pac.min.js'
  js:
    expand: true
    cwd: 'src/js'
    src: ['**/*']
    dest: 'build/js/'
  lib:
    expand: true
    cwd: 'lib'
    src: ['**/*']
    dest: 'build/lib/'
  img:
    expand: true
    cwd: 'img'
    src: ['**/*']
    dest: 'build/img/'
  popup:
    expand: true
    cwd: 'src/popup'
    src: ['**/*']
    dest: 'build/popup/'
