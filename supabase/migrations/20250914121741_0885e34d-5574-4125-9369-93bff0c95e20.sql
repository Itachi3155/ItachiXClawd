-- Check if the trigger exists and create it if missing
DO $$
BEGIN
    -- Drop existing trigger if it exists
    DROP TRIGGER IF EXISTS trigger_create_sales_notification ON public.sales;
    
    -- Create the trigger to call the notification function on sales insert
    CREATE TRIGGER trigger_create_sales_notification
        AFTER INSERT ON public.sales
        FOR EACH ROW
        EXECUTE FUNCTION public.create_sales_notification();
        
    RAISE NOTICE 'Sales notification trigger created successfully';
END $$;