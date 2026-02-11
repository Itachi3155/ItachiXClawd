CREATE OR REPLACE FUNCTION public.get_agent_monthly_contract_status(
  p_agent_id uuid,
  p_start_date date,
  p_end_date date
)
RETURNS TABLE(
  monthly_contract_hours numeric,
  total_net_hours numeric,
  sick_days_count integer,
  vacation_days_count integer,
  adjusted_contract_hours numeric,
  delta_hours numeric,
  fulfillment_percent numeric,
  working_days_count integer,
  avg_hours_per_day numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contract_hours NUMERIC;
  v_total_net_hours NUMERIC;
  v_sick_days INTEGER;
  v_vacation_days INTEGER;
  v_working_days INTEGER;
  v_expected_working_days INTEGER;
  v_hours_per_day NUMERIC;
  v_adjusted_contract NUMERIC;
BEGIN
  -- Get contract hours from users table
  SELECT u.monthly_contract_hours INTO v_contract_hours
  FROM users u
  WHERE u.id = p_agent_id;
  
  -- Count sick days in period
  SELECT COUNT(DISTINCT sd.date) INTO v_sick_days
  FROM sick_days sd
  WHERE sd.agent_id = p_agent_id
    AND sd.date BETWEEN p_start_date AND p_end_date;
  
  -- Count approved vacation days in period
  SELECT COUNT(*) INTO v_vacation_days
  FROM (
    SELECT generate_series(
      GREATEST(v.start_date, p_start_date),
      LEAST(v.end_date, p_end_date),
      '1 day'::interval
    )::date as vacation_date
    FROM vacations v
    WHERE v.agent_id = p_agent_id
      AND v.status = 'approved'
      AND v.start_date <= p_end_date
      AND v.end_date >= p_start_date
  ) vacation_dates;
  
  -- Count actual working days (days with sessions)
  SELECT COUNT(DISTINCT ws.date) INTO v_working_days
  FROM work_sessions ws
  WHERE ws.agent_id = p_agent_id
    AND ws.date BETWEEN p_start_date AND p_end_date
    AND ws.start_time IS NOT NULL;
  
  -- Calculate expected working days (5-day work week)
  v_expected_working_days := ROUND(
    (p_end_date - p_start_date + 1) * 5.0 / 7.0
  );
  
  -- Hours per expected working day
  v_hours_per_day := CASE 
    WHEN v_expected_working_days > 0 AND v_contract_hours IS NOT NULL
    THEN v_contract_hours / v_expected_working_days
    ELSE 0 
  END;
  
  -- Adjusted contract hours = remove sick/vacation days
  v_adjusted_contract := v_hours_per_day * (
    v_expected_working_days - COALESCE(v_sick_days, 0) - COALESCE(v_vacation_days, 0)
  );
  
  -- Get total net hours from work sessions
  SELECT COALESCE(SUM(ws2.net_hours), 0) INTO v_total_net_hours
  FROM work_sessions ws2
  WHERE ws2.agent_id = p_agent_id
    AND ws2.date BETWEEN p_start_date AND p_end_date
    AND ws2.start_time IS NOT NULL;
  
  RETURN QUERY SELECT
    COALESCE(v_contract_hours, 0)::numeric,
    COALESCE(v_total_net_hours, 0)::numeric,
    COALESCE(v_sick_days, 0)::integer,
    COALESCE(v_vacation_days, 0)::integer,
    ROUND(COALESCE(v_adjusted_contract, 0), 1)::numeric,
    ROUND(COALESCE(v_total_net_hours, 0) - COALESCE(v_adjusted_contract, 0), 1)::numeric,
    (CASE 
      WHEN v_adjusted_contract > 0 
      THEN ROUND((v_total_net_hours / v_adjusted_contract) * 100, 1)
      ELSE 0
    END)::numeric,
    COALESCE(v_working_days, 0)::integer,
    (CASE 
      WHEN v_working_days > 0 
      THEN ROUND(v_total_net_hours / v_working_days, 2)
      ELSE 0
    END)::numeric;
END;
$$;