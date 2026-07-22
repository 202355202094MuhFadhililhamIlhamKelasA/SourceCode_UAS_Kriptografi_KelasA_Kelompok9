const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL      = 'https://vijshswzfardyiryvecm.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZpanNoc3d6ZmFyZHlpcnl2ZWNtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQxNDE3MTcsImV4cCI6MjA5OTcxNzcxN30.zZiefbY3qz11oqq07H0qKI4Fp1Np1FmxddNtBFucm3g';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function test() {
  try {
    const { data, error } = await supabase.from('system_config').select('*').limit(1);
    if (error) {
      console.error('Supabase error:', error.message);
    } else {
      console.log('Supabase connection success! Data:', data);
    }
  } catch (err) {
    console.error('Execution error:', err.message);
  }
}

test();
