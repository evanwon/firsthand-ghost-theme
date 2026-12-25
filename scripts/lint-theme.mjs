// Checks the theme, here or in the folder it is given, with gscan, Ghost's validator. Gscan's own command succeeds in spite of
// warnings, and even if it can't read the theme.
import gscan from 'gscan';

const {results: {error, warning}, checkedVersion} = gscan.format(await gscan.check(process.argv[2] ?? 'theme'), {format: 'cli', verbose: true});
for (const {level, rule, details, failures = []} of [...error, ...warning]) {
  console.error(`${level}: ${rule}\n${details}\n${failures.map(({ref, message = ''}) => `  ${ref} ${message}`).join('\n')}\n`);
}
console.log(`gscan for Ghost ${checkedVersion}: ${error.length} errors, ${warning.length} warnings.`);
process.exitCode = error.length + warning.length ? 1 : 0;
