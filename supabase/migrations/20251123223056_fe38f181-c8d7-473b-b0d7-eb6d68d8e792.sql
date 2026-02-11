-- =====================================================
-- Monatssoll-Berechnung mit Krank-/Urlaubsberücksichtigung
-- =====================================================

-- Funktion: Einzelner Agent - Monatssoll-Status
CREATE OR REPLACE FUNCTION public.get_agent_monthly_contract_status(
  p_agent_id UUID,
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE(
  monthly_contract_hours NUMERIC,
  total_net_hours NUMERIC,
  sick_days_count INTEGER,
  vacation_days_count INTEGER,
  adjusted_contract_hours NUMERIC,
  delta_hours NUMERIC,
  fulfillment_percent NUMERIC,
  working_days_count INTEGER,
  avg_hours_per_day NUMERIC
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
  SELECT monthly_contract_hours INTO v_contract_hours
  FROM users
  WHERE id = p_agent_id;
  
  -- Count sick days in period
  SELECT COUNT(DISTINCT date) INTO v_sick_days
  FROM sick_days
  WHERE agent_id = p_agent_id
    AND date BETWEEN p_start_date AND p_end_date;
  
  -- Count approved vacation days in period
  SELECT COUNT(*) INTO v_vacation_days
  FROM (
    SELECT generate_series(
      GREATEST(start_date, p_start_date),
      LEAST(end_date, p_end_date),
      '1 day'::interval
    )::date as vacation_date
    FROM vacations
    WHERE agent_id = p_agent_id
      AND status = 'approved'
      AND start_date <= p_end_date
      AND end_date >= p_start_date
  ) vacation_dates;
  
  -- Count actual working days (days with sessions)
  SELECT COUNT(DISTINCT date) INTO v_working_days
  FROM work_sessions
  WHERE agent_id = p_agent_id
    AND date BETWEEN p_start_date AND p_end_date
    AND start_time IS NOT NULL;
  
  -- Calculate expected working days in month (assuming 5-day work week)
  -- (days in period / 7) * 5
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
  SELECT COALESCE(SUM(net_hours), 0) INTO v_total_net_hours
  FROM work_sessions
  WHERE agent_id = p_agent_id
    AND date BETWEEN p_start_date AND p_end_date
    AND start_time IS NOT NULL;
  
  RETURN QUERY SELECT
    COALESCE(v_contract_hours, 0) as monthly_contract_hours,
    COALESCE(v_total_net_hours, 0) as total_net_hours,
    COALESCE(v_sick_days, 0) as sick_days_count,
    COALESCE(v_vacation_days, 0) as vacation_days_count,
    ROUND(COALESCE(v_adjusted_contract, 0), 1) as adjusted_contract_hours,
    ROUND(COALESCE(v_total_net_hours, 0) - COALESCE(v_adjusted_contract, 0), 1) as delta_hours,
    CASE 
      WHEN v_adjusted_contract > 0 
      THEN ROUND((v_total_net_hours / v_adjusted_contract) * 100, 1)
      ELSE 0
    END as fulfillment_percent,
    COALESCE(v_working_days, 0) as working_days_count,
    CASE 
      WHEN v_working_days > 0 
      THEN ROUND(v_total_net_hours / v_working_days, 2)
      ELSE 0
    END as avg_hours_per_day;
END;
$$;

-- Funktion: Team-Übersicht - Monatssoll-Status (für Teamleader/WMF)
CREATE OR REPLACE FUNCTION public.get_team_monthly_contract_status(
  p_project_id UUID,
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE(
  agent_id UUID,
  agent_name TEXT,
  monthly_contract_hours NUMERIC,
  total_net_hours NUMERIC,
  sick_days_count INTEGER,
  vacation_days_count INTEGER,
  adjusted_contract_hours NUMERIC,
  delta_hours NUMERIC,
  fulfillment_percent NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    u.id,
    u.name,
    status.monthly_contract_hours,
    status.total_net_hours,
    status.sick_days_count,
    status.vacation_days_count,
    status.adjusted_contract_hours,
    status.delta_hours,
    status.fulfillment_percent
  FROM users u
  JOIN project_agents pa ON pa.agent_id = u.id
  CROSS JOIN LATERAL get_agent_monthly_contract_status(u.id, p_start_date, p_end_date) status
  WHERE pa.project_id = p_project_id
  ORDER BY u.name;
END;
$$;