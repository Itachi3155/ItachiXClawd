-- Create trigger to delete auth user when public user is deleted
CREATE TRIGGER trigger_handle_user_deletion
  AFTER DELETE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_user_deletion();