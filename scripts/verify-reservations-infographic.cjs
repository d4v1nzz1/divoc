// Compatibility entry point: learning now uses dedicated pages instead of a modal.
if (process.env.VERIFY_LIVE === '1') process.env.LEARNING_BASE = 'https://ops.cdivoc.com';
require('./verify-learning-pages.cjs');
