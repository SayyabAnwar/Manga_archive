-- Run only after the first manual cache refresh succeeds and an initial
-- full-load duration/DB impact has been approved by the DBA.
-- Requires CREATE JOB. Adjust the interval to the archive's change rate.
BEGIN
  DBMS_SCHEDULER.CREATE_JOB(
    JOB_NAME        => 'MANGA_ARCHIVE_REFRESH_JOB',
    JOB_TYPE        => 'STORED_PROCEDURE',
    JOB_ACTION      => 'MANGA_ARCHIVE_PKG.REFRESH_ARCHIVE_CACHE',
    START_DATE      => SYSTIMESTAMP + INTERVAL '15' MINUTE,
    REPEAT_INTERVAL => 'FREQ=MINUTELY;INTERVAL=15',
    ENABLED         => TRUE,
    AUTO_DROP       => FALSE,
    COMMENTS        => 'Refresh local Manga Archive metadata snapshot from EASYARCPROD_DB.'
  );
END;
/

-- Monitor:
-- SELECT LOG_DATE, STATUS, RUN_DURATION, ADDITIONAL_INFO
--   FROM USER_SCHEDULER_JOB_RUN_DETAILS
--  WHERE JOB_NAME = 'MANGA_ARCHIVE_REFRESH_JOB'
--  ORDER BY LOG_DATE DESC;
