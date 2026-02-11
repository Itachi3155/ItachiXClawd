import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface CreateUserRequest {
  email: string;
  name: string;
  role: 'HR' | 'TEAMLEADER' | 'AGENT' | 'WMF';
  monthly_contract_hours?: number;
  tax_class?: number | null;
}

// Generate a secure random password server-side
function generateSecurePassword(length: number = 16): string {
  const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
  const randomBytes = new Uint8Array(length);
  crypto.getRandomValues(randomBytes);
  
  let password = '';
  for (let i = 0; i < length; i++) {
    password += charset[randomBytes[i] % charset.length];
  }
  return password;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Validate authorization header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      console.error('No authorization header provided');
      return new Response(
        JSON.stringify({ error: 'Unauthorized: Missing authorization header' }),
        { status: 401, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }

    // Create admin client
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );

    // Verify the caller using getClaims (works with edge functions)
    const token = authHeader.replace('Bearer ', '');
    const { data: claimsData, error: claimsError } = await supabaseAdmin.auth.getUser(token);
    
    if (claimsError || !claimsData?.user) {
      console.error('Auth verification failed:', claimsError);
      return new Response(
        JSON.stringify({ error: 'Unauthorized: Invalid token' }),
        { status: 401, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }
    
    const callerAuth = claimsData.user;

    // Check caller's role from the users table
    const { data: callerData, error: callerError } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('auth_user_id', callerAuth.id)
      .single();

    if (callerError || !callerData) {
      console.error('Failed to get caller role:', callerError);
      return new Response(
        JSON.stringify({ error: 'Unauthorized: User not found' }),
        { status: 401, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }

    // Only HR can create users
    if (callerData.role !== 'HR') {
      console.error('Unauthorized: Caller is not HR. Role:', callerData.role);
      return new Response(
        JSON.stringify({ error: 'Forbidden: Only HR can create users' }),
        { status: 403, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }

    // Parse and validate request body
    const body = await req.json();
    const { email, name, role, monthly_contract_hours, tax_class } = body as CreateUserRequest;

    if (!email || !name || !role) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields: email, name, role' }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }

    // Comprehensive name validation (server-side)
    const sanitizedName = name.trim().replace(/<[^>]*>/g, '').replace(/[<>]/g, '');
    if (sanitizedName.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Name cannot be empty' }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }
    if (sanitizedName.length > 100) {
      return new Response(
        JSON.stringify({ error: 'Name must be 100 characters or less' }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }
    // Only reject names with truly dangerous characters (XSS prevention)
    const dangerousChars = /[<>{}[\]\\`]/;
    if (dangerousChars.test(sanitizedName)) {
      return new Response(
        JSON.stringify({ error: 'Name enthaelt ungueltige Sonderzeichen.' }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }

  // Normalize email: replace German umlauts and remove invalid characters
    let normalizedEmail = email
      .toLowerCase()
      .trim()
      .replace(/ü/g, 'ue')
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ß/g, 'ss')
      .replace(/,/g, '') // Remove stray commas from CSV parsing
      .replace(/[^a-z0-9@._-]/g, ''); // Remove any other invalid characters
    
    // Validate email format (comprehensive)
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return new Response(
        JSON.stringify({ error: 'Invalid email format: ' + normalizedEmail }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }
    if (normalizedEmail.length > 254) {
      return new Response(
        JSON.stringify({ error: 'Email address is too long (max 254 characters)' }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }

    // Validate role
    const validRoles = ['HR', 'TEAMLEADER', 'AGENT', 'WMF'];
    if (!validRoles.includes(role)) {
      return new Response(
        JSON.stringify({ error: 'Invalid role. Must be one of: HR, TEAMLEADER, AGENT, WMF' }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      );
    }

    // Validate monthly_contract_hours (if provided)
    let validatedMonthlyHours: number | undefined = undefined;
    if (monthly_contract_hours !== undefined && monthly_contract_hours !== null) {
      const hours = Number(monthly_contract_hours);
      if (isNaN(hours) || hours < 0 || hours > 280) {
        return new Response(
          JSON.stringify({ error: 'Monthly contract hours must be between 0 and 280' }),
          { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
        );
      }
      validatedMonthlyHours = hours;
    }

    // Validate tax_class (if provided)
    let validatedTaxClass: number | null | undefined = undefined;
    if (tax_class !== undefined && tax_class !== null) {
      const taxClassNum = Number(tax_class);
      if (isNaN(taxClassNum) || taxClassNum < 1 || taxClassNum > 6) {
        return new Response(
          JSON.stringify({ error: 'Tax class must be between 1 and 6' }),
          { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
        );
      }
      validatedTaxClass = taxClassNum;
    }

    console.log('Creating user:', { email: normalizedEmail, name: sanitizedName, role, monthly_contract_hours: validatedMonthlyHours, calledBy: callerAuth.id });

    // Generate secure random password server-side
    const securePassword = generateSecurePassword(16);

    // Create user using admin API (no auto-login)
    const { data: userData, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password: securePassword,
      email_confirm: true, // Auto-confirm email
      user_metadata: {
        name: sanitizedName,
        role: role,
      },
    });

    if (createError) {
      console.error('Error creating user:', createError);
      
      // Handle specific error cases with appropriate status codes
      if (createError.message?.includes('already been registered') || 
          createError.message?.includes('already exists')) {
        return new Response(
          JSON.stringify({ error: 'Ein Benutzer mit dieser E-Mail existiert bereits: ' + normalizedEmail }),
          { status: 409, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
        );
      }
      
      throw createError;
    }

    console.log('User created successfully:', userData.user?.id);

    // Update monthly_contract_hours and tax_class if provided
    // For AGENT role, default tax_class to 1 if not specified
    const effectiveTaxClass = role === 'AGENT' && validatedTaxClass === undefined ? 1 : validatedTaxClass;
    
    if (userData.user && (validatedMonthlyHours !== undefined || effectiveTaxClass !== undefined)) {
      const updateData: { monthly_contract_hours?: number; tax_class?: number | null } = {};
      if (validatedMonthlyHours !== undefined) updateData.monthly_contract_hours = validatedMonthlyHours;
      if (effectiveTaxClass !== undefined) updateData.tax_class = effectiveTaxClass;
      
      const { error: updateError } = await supabaseAdmin
        .from('users')
        .update(updateData)
        .eq('auth_user_id', userData.user.id);
      
      if (updateError) {
        console.error('Error updating user data:', updateError);
        // Don't throw, user was already created
      }
    }

    // Trigger password reset email so user can set their own password
    const { error: resetError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: normalizedEmail,
    });

    if (resetError) {
      console.warn('Failed to generate password reset link:', resetError);
      // Don't fail the request, user was created
    }

    return new Response(
      JSON.stringify({ 
        success: true,
        user: {
          id: userData.user?.id,
          email: userData.user?.email,
          name: sanitizedName,
          role: role
        },
        message: 'User created. Password reset email will be sent.'
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          ...corsHeaders,
        },
      }
    );
  } catch (error: any) {
    console.error('Error in create-user-no-login function:', error);
    return new Response(
      JSON.stringify({ 
        error: error.message || 'Failed to create user'
      }),
      {
        status: 500,
        headers: { 
          'Content-Type': 'application/json',
          ...corsHeaders 
        },
      }
    );
  }
});
