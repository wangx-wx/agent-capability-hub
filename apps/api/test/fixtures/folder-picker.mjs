if (process.argv.includes('cancel')) {
  process.stderr.write('User canceled. (-128)');
  process.exitCode = 1;
} else process.stdout.write(process.cwd() + '\n');
