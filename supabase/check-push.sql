-- Read-only: shows whether the every-minute reminder check is reaching the website.
select jobname, schedule, active from cron.job;
select status, return_message, start_time from cron.job_run_details order by start_time desc limit 3;
select status_code, left(content::text, 120) as reply, created from net._http_response order by created desc limit 3;
select count(*) as phones_with_notifications from public.push_subscriptions;
