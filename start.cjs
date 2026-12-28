// Entry file for hosts such as Hostinger, whose server opens the program with require().
// server.js is a module that waits for the database first, and only import() can open that.
import('./server.js').catch((err) => {
  console.error(err);
  process.exit(1);
});
