-- Apply after 0109 and 0110 in the app project. Delivery uses the existing
-- owner ping worker. PostgreSQL handles local time conversion inside the job.
begin;
select cron.unschedule(jobid) from cron.job where jobname in ('haigen-morning','haigen-receipt-expiry');
select cron.schedule('haigen-morning','* * * * *','select public.catalog_clock()');
select cron.schedule('haigen-receipt-expiry','*/10 * * * *','select public.catalog_purge()');
commit;
