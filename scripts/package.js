// Builds the package of the extension for the platform of this machine, with
// the alloy program of a build of alloy-cpp and the licenses of its solvers:
//   node scripts/package.js <build folder of alloy-cpp>
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');

const buildFolder = path.resolve(process.argv[2] || '');
const extensionFolder = path.join(__dirname, '..');
const programFolder = path.join(extensionFolder, 'bin');
const dependencies = path.join(buildFolder, '_deps');
const cache = fs.readFileSync(path.join(buildFolder, 'CMakeCache.txt'), 'utf8');

// The source folder of a solver, which CMake downloads or gets as an option.
function sourceFolder(solver) {
    const option = cache.match(new RegExp(`^FETCHCONTENT_SOURCE_DIR_${solver.toUpperCase()}:PATH=(.+)$`, 'm'));
    return option ? option[1] : path.join(dependencies, solver + '-src');
}

fs.rmSync(programFolder, { recursive: true, force: true });
fs.mkdirSync(path.join(programFolder, 'licenses'), { recursive: true });
fs.copyFileSync(path.join(buildFolder, 'alloy'), path.join(programFolder, 'alloy'));
const alloySource = cache.match(/^CMAKE_HOME_DIRECTORY:INTERNAL=(.+)$/m)[1];
fs.copyFileSync(path.join(alloySource, 'LICENSE'), path.join(programFolder, 'licenses', 'alloy-cpp.txt'));
for (const solver of ['cadical', 'glucose', 'minisat', 'minisatprover'])
    fs.copyFileSync(path.join(sourceFolder(solver), 'LICENSE'), path.join(programFolder, 'licenses', solver + '.txt'));

// vsce runs with the Node.js that runs this script.
const vsce = fs.realpathSync(execFileSync('which', ['vsce'], { encoding: 'utf8' }).trim());
execFileSync(process.execPath, [vsce, 'package', '--target', `${process.platform}-${process.arch}`], { cwd: extensionFolder, stdio: 'inherit' });
