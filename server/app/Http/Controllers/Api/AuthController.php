<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\ActivityLogService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;
use Illuminate\Support\Carbon;
use Laravel\Socialite\Facades\Socialite;

class AuthController extends Controller
{
    public function register(Request $request)
    {
        if ($request->input('role') === 'rider') {
            return $this->riderRegister($request);
        }

        if ($request->input('role') === 'seller') {
            if (!$request->filled('username') && $request->filled('business_name')) {
                // Generate username from business_name
                $baseUsername = Str::slug($request->input('business_name'), '');
                $baseUsername = preg_replace('/[^A-Za-z0-9]/', '', $baseUsername);
                if (empty($baseUsername)) {
                    $baseUsername = 'seller_' . Str::random(6);
                }
                $username = substr($baseUsername, 0, 20);
                $suffix = 1;
                while (User::where('username', $username)->exists()) {
                    $username = substr($baseUsername, 0, 15) . $suffix;
                    $suffix++;
                }
                $request->merge(['username' => $username]);
            }
        }

        $rules = [
            'fullname' => ['required', 'string', 'max:255', 'regex:/^[\pL\s\.\'\-]+$/u'],
            'business_name' => [$request->input('role') === 'seller' ? 'required' : 'nullable', 'string', 'max:255', $request->input('role') === 'seller' ? 'unique:users,business_name' : ''],
            'username' => ['required', 'string', 'max:255', 'alpha_num', 'unique:users,username'],
            'email' => ['nullable', 'email', 'max:255', 'unique:users,email'],
            'phone' => ['required', 'string', 'max:30'],
            'password' => ['required', 'string', 'min:6', 'max:72'],
            'role' => ['nullable', 'in:customer,reseller,seller,admin'],
            'status' => ['nullable', 'in:pending,under_review,active,suspended,verified,rejected'],
        ];

        if ($request->input('role') === 'seller') {
            $rules['organization_name'] = ['nullable', 'string', 'max:255'];
            $rules['shop_image'] = ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'];
            $rules['permit'] = ['required', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:10240'];
            $rules['permit_issue_date'] = ['required', 'date'];
            $rules['permit_expiry_date'] = ['required', 'date', 'after_or_equal:permit_issue_date'];
            $rules['latitude'] = ['nullable', 'numeric', 'between:-90,90'];
            $rules['longitude'] = ['nullable', 'numeric', 'between:-180,180'];
            $rules['full_address'] = ['nullable', 'string', 'max:500'];
        }

        $validator = Validator::make($request->all(), $rules);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $data = $validator->validated();

        $user = User::create([
            'fullname' => $data['fullname'],
            'business_name' => $data['business_name'] ?? null,
            'username' => $data['username'],
            'email' => $data['email'] ?? null,
            'phone' => $data['phone'] ?? null,
            'password' => Hash::make($data['password']),
            'role' => $data['role'] ?? 'customer',
            'status' => $data['status'] ?? 'active',
        ]);

        if (in_array($user->role, ['seller', 'reseller'])) {
            $permitPath = null;
            if ($request->hasFile('permit')) {
                $permitPath = $request->file('permit')->store('permits', 'public');
            }

            $shopImagePath = null;
            if ($request->hasFile('shop_image')) {
                $shopImagePath = $request->file('shop_image')->store('sellers', 'public');
            }

            $issueDate = $request->input('permit_issue_date') ? Carbon::parse($request->input('permit_issue_date')) : null;
            $expiryDate = $request->input('permit_expiry_date') ? Carbon::parse($request->input('permit_expiry_date')) : null;

            $farmStatus = $user->status === 'verified' ? 'approved' : 'pending';

            if ($expiryDate && $expiryDate->isPast()) {
                $farmStatus = 'suspended';
                $user->status = 'suspended';
                $user->save();
            }

            $location = $request->input('full_address') ?: 'Roxas City, Capiz';
            $fullAddress = $request->input('full_address') ?: null;
            $lat = $request->filled('latitude') ? $request->input('latitude') : null;
            $lng = $request->filled('longitude') ? $request->input('longitude') : null;

            \App\Models\Farm::create([
                'user_id' => $user->id,
                'name' => $data['business_name'] ?? ($user->fullname . ' Farm'),
                'organization_name' => $data['organization_name'] ?? null,
                'permit_status' => $farmStatus,
                'permit_file' => $permitPath,
                'shop_image' => $shopImagePath,
                'permit_issue_date' => $issueDate ? $issueDate->toDateString() : null,
                'permit_expiry_date' => $expiryDate ? $expiryDate->toDateString() : null,
                'location' => $location,
                'full_address' => $fullAddress,
                'latitude' => $lat,
                'longitude' => $lng,
                'description' => 'Newly registered local poultry farm.',
                'rating' => 5.0,
            ]);
        }

        $token = $user->createToken('api-token')->plainTextToken;

        ActivityLogService::log('User registered', $user->id);

        if (in_array($user->role, ['seller', 'reseller'])) {
            $user->load('farm');
        }

        return response()->json(['user' => $user, 'token' => $token]);
    }

    public function riderRegister(Request $request)
    {
        // Support alternative field names for files if uploaded
        if (!$request->hasFile('photo') && $request->hasFile('photo_2x2')) {
            $request->files->set('photo', $request->file('photo_2x2'));
        }
        if (!$request->hasFile('license') && $request->hasFile('license_photo')) {
            $request->files->set('license', $request->file('license_photo'));
        }

        $rules = [
            'fullname' => ['required', 'string', 'max:255', 'regex:/^[\pL\s\.\'\-]+$/u'],
            'username' => ['nullable', 'string', 'max:255', 'alpha_dash', 'unique:users,username'],
            'phone' => ['required', 'string', 'max:30'],
            'address' => ['required', 'string', 'max:500'],
            'password' => ['required', 'string', 'min:6', 'max:72'],
            'photo' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'license' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120'],
            'vehicle_type' => ['nullable', 'string', 'max:100'],
            'plate_number' => ['nullable', 'string', 'max:50'],
        ];

        if (!$request->filled('username')) {
            $baseUsername = Str::slug($request->input('fullname'), '');
            $baseUsername = preg_replace('/[^A-Za-z0-9]/', '', $baseUsername);
            if (empty($baseUsername)) {
                $baseUsername = 'rider_' . Str::random(6);
            }
            $username = substr($baseUsername, 0, 15);
            $suffix = 1;
            while (User::where('username', $username)->exists()) {
                $username = substr($baseUsername, 0, 12) . $suffix;
                $suffix++;
            }
            $request->merge(['username' => $username]);
        }

        $validator = Validator::make($request->all(), $rules);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $data = $validator->validated();

        $photoPath = null;
        if ($request->hasFile('photo')) {
            $photoPath = $request->file('photo')->store('riders', 'public');
        }

        $licensePath = null;
        if ($request->hasFile('license')) {
            $licensePath = $request->file('license')->store('rider_licenses', 'public');
        }

        $user = User::create([
            'fullname' => $data['fullname'],
            'username' => $data['username'],
            'phone' => $data['phone'],
            'password' => Hash::make($data['password']),
            'role' => 'rider',
            'status' => 'pending',
        ]);

        $rider = \App\Models\Rider::create([
            'user_id' => $user->id,
            'fullname' => $data['fullname'],
            'phone' => $data['phone'],
            'address' => $data['address'],
            'photo_path' => $photoPath,
            'license_photo_path' => $licensePath,
            'vehicle_type' => $data['vehicle_type'] ?? null,
            'plate_number' => $data['plate_number'] ?? null,
            'status' => 'pending',
        ]);

        ActivityLogService::log("Rider application submitted: {$user->fullname} ({$user->username})", $user->id);

        return response()->json([
            'message' => 'Rider registration submitted successfully! Your account is currently pending administrator approval before you can access the rider portal.',
            'user' => $user,
            'rider' => $rider,
        ], 201);
    }

    public function login(Request $request)
    {
        $rules = [
            'password' => ['required', 'string', 'min:6', 'max:72'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:30'],
        ];

        if ($request->filled('business_name')) {
            $rules['business_name'] = ['required', 'string', 'max:255'];
        } else {
            $rules['username'] = ['required', 'string'];
        }

        $validator = Validator::make($request->all(), $rules);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $user = null;
        if ($request->filled('business_name')) {
            $user = User::where('business_name', $request->input('business_name'))->first();
        } else {
            $identifier = $request->input('username');
            $user = User::where('username', $identifier)
                ->orWhere('email', $identifier)
                ->orWhere('phone', $identifier)
                ->first();
        }

        if (! $user || ! $user->password || ! Hash::check($request->input('password'), $user->password)) {
            return response()->json(['message' => 'Invalid credentials'], 401);
        }

        // Account status checks (only suspended accounts are completely blocked from logging in)
        if ($user->status === 'suspended') {
            return response()->json([
                'message' => 'Your account has been suspended by an administrator. Please contact support.',
            ], 403);
        }

        if ($request->filled('phone')) {
            $phoneInput = trim($request->input('phone'));
            if (empty($user->phone)) {
                $user->phone = $phoneInput;
                $user->save();
            } else {
                $cleanInput = preg_replace('/[^0-9]/', '', $phoneInput);
                $cleanUser = preg_replace('/[^0-9]/', '', $user->phone);
                if (!empty($cleanInput) && !empty($cleanUser) && $cleanInput !== $cleanUser) {
                    return response()->json(['message' => 'Phone number does not match account records.'], 401);
                }
            }
        }

        $token = $user->createToken('api-token')->plainTextToken;

        ActivityLogService::log('User logged in', $user->id);

        if (in_array($user->role, ['seller', 'reseller'])) {
            $user->load('farm');
        } elseif ($user->role === 'rider') {
            $user->load('rider');
        }

        return response()->json(['user' => $user, 'token' => $token]);
    }

    public function googleLogin(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'credential' => ['nullable', 'string'],
            'demo' => ['sometimes', 'boolean'],
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $credential = $request->input('credential');
        $googleId = null;
        $email = null;
        $fullname = null;

        if ($credential) {
            $response = Http::get('https://oauth2.googleapis.com/tokeninfo', [
                'id_token' => $credential,
            ]);

            if (! $response->ok()) {
                return response()->json(['message' => 'Invalid Google credential'], 401);
            }

            $payload = $response->json();
            $clientId = config('services.google.client_id');

            if ($clientId && ($payload['aud'] ?? null) !== $clientId) {
                return response()->json(['message' => 'Google token audience mismatch'], 401);
            }

            $googleId = $payload['sub'] ?? null;
            $email = $payload['email'] ?? null;
            $fullname = $payload['name'] ?? ($payload['given_name'] ?? 'Google User');
        } elseif ($request->boolean('demo')) {
            $googleId = 'demo-google-' . Str::random(8);
            $email = 'demo.google@poultrylink.test';
            $fullname = 'Google Demo User';
        } else {
            return response()->json(['message' => 'Google credential required'], 422);
        }

        if (! $googleId) {
            return response()->json(['message' => 'Unable to verify Google account'], 422);
        }

        $user = User::where('google_id', $googleId)->first();

        if (! $user && $email) {
            $user = User::where('email', $email)->first();
            if ($user) {
                $user->update(['google_id' => $googleId]);
            }
        }

        if (! $user) {
            $baseUsername = 'g' . substr(preg_replace('/[^a-z0-9]/', '', strtolower($googleId)), 0, 12);
            $username = $baseUsername;
            $suffix = 1;

            while (User::where('username', $username)->exists()) {
                $username = $baseUsername . $suffix;
                $suffix++;
            }

            $user = User::create([
                'fullname' => $fullname,
                'username' => $username,
                'email' => $email,
                'google_id' => $googleId,
                'role' => 'customer',
                'status' => 'active',
                'password' => null,
            ]);
        }

        $token = $user->createToken('api-token')->plainTextToken;

        ActivityLogService::log('User logged in via Google', $user->id);

        if (in_array($user->role, ['seller', 'reseller'])) {
            $user->load('farm');
        }

        return response()->json(['user' => $user, 'token' => $token]);
    }

    public function googleRedirect(Request $request)
    {
        $role = strtolower(trim((string) $request->query('role', $request->input('role', 'customer'))));
        if (!in_array($role, ['customer', 'seller', 'rider'], true)) {
            $role = 'customer';
        }

        // Check if Google Client ID is configured. If not, bypass to callback directly for mock/demo purposes.
        if (!config('services.google.client_id')) {
            $state = base64_encode(json_encode(['role' => $role, 'mock' => true]));
            return redirect()->route('google.callback', [
                'state' => $state,
                'code' => 'mock-code',
            ]);
        }

        $state = base64_encode(json_encode(['role' => $role]));

        return Socialite::driver('google')
            ->stateless()
            ->with(['state' => $state])
            ->redirect();
    }

    public function googleCallback(Request $request)
    {
        $frontendUrl = rtrim(env('FRONTEND_URL') ?: config('app.frontend_url', 'http://localhost:5173'), '/');

        $stateData = [];
        if ($request->filled('state')) {
            $decoded = json_decode(base64_decode((string) $request->input('state')), true);
            if (is_array($decoded)) {
                $stateData = $decoded;
            }
        }

        $requestedRole = strtolower(trim((string) ($stateData['role'] ?? $request->query('role', 'customer'))));
        if (!in_array($requestedRole, ['customer', 'seller', 'rider'], true)) {
            $requestedRole = 'customer';
        }
        $isMock = $stateData['mock'] ?? false;

        $googleUser = null;
        if ($isMock || !config('services.google.client_id')) {
            $googleUser = new \Laravel\Socialite\Two\User();
            $googleUser->map([
                'id' => 'demo-google-' . Str::random(8),
                'email' => 'demo.google@poultrylink.test',
                'name' => 'Google Demo User',
            ]);
        } else {
            try {
                $googleUser = Socialite::driver('google')->stateless()->user();
            } catch (\Exception $e) {
                return redirect()->away($frontendUrl . '/login?error=' . urlencode('Google authentication failed: ' . $e->getMessage()));
            }
        }

        if (!$googleUser || !$googleUser->getId()) {
            return redirect()->away($frontendUrl . '/login?error=' . urlencode('Unable to retrieve Google user.'));
        }

        $googleId = $googleUser->getId();
        $email = $googleUser->getEmail();
        $fullname = $googleUser->getName() ?? 'Google User';

        $user = User::where('google_id', $googleId)->first();

        if (!$user && $email) {
            $user = User::where('email', $email)->first();
            if ($user) {
                $user->update(['google_id' => $googleId]);
            }
        }

        if (!$user) {
            $baseUsername = 'g' . substr(preg_replace('/[^a-z0-9]/', '', strtolower($googleId)), 0, 12);
            $username = $baseUsername;
            $suffix = 1;

            while (User::where('username', $username)->exists()) {
                $username = $baseUsername . $suffix;
                $suffix++;
            }

            $user = User::create([
                'fullname' => $fullname,
                'username' => $username,
                'email' => $email,
                'google_id' => $googleId,
                'role' => $requestedRole,
                'status' => $requestedRole === 'customer' ? 'active' : 'pending',
                'password' => null,
            ]);
        }

        $user->load(['farm', 'rider']);

        $hasCompletedSellerProfile = $user->farm && !empty($user->farm->permit_file);
        $hasCompletedRiderProfile = $user->rider && !empty($user->rider->license_photo_path) && !empty($user->rider->photo_path);

        if ($user->role === 'admin') {
            $effectiveRole = 'admin';
            $needsRegistration = false;
        } elseif (!$hasCompletedSellerProfile && !$hasCompletedRiderProfile) {
            // User does not have a completed seller or rider profile yet — adopt the requested portal role cleanly
            $targetStatus = $requestedRole === 'customer' ? 'active' : 'pending';
            if ($user->role !== $requestedRole || $user->status !== $targetStatus) {
                $user->role = $requestedRole;
                $user->status = $targetStatus;
                $user->save();
            }
            $effectiveRole = $requestedRole;
            $needsRegistration = in_array($effectiveRole, ['seller', 'rider'], true);
        } else {
            // User already has a completed seller or rider profile
            if ($requestedRole === 'seller' && !$hasCompletedSellerProfile) {
                $effectiveRole = 'seller';
                $needsRegistration = true;
            } elseif ($requestedRole === 'rider' && !$hasCompletedRiderProfile) {
                $effectiveRole = 'rider';
                $needsRegistration = true;
            } else {
                $effectiveRole = $user->role === 'reseller' ? 'seller' : $user->role;
                $needsRegistration = false;
            }
        }

        $token = $user->createToken('api-token')->plainTextToken;

        ActivityLogService::log('User logged in via Google', $user->id);

        $queryParams = [
            'token' => $token,
            'role' => $effectiveRole,
            'needs_registration' => $needsRegistration ? '1' : '0',
            'google_id' => $googleId,
            'email' => $email ?? '',
            'fullname' => $user->fullname ?? $fullname,
            'user' => json_encode($user),
        ];

        return redirect()->away($frontendUrl . '/auth/callback?' . http_build_query($queryParams));
    }

    public function googleRegister(Request $request)
    {
        $existingUser = User::where('google_id', $request->input('google_id'))
            ->when($request->filled('email'), fn ($q) => $q->orWhere('email', $request->input('email')))
            ->first();

        $rules = [
            'google_id' => ['required', 'string'],
            'fullname' => ['required', 'string', 'max:255', 'regex:/^[\pL\s\.\'\-]+$/u'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['required', 'string', 'max:30'],
            'role' => ['required', 'in:customer,seller,reseller'],
        ];

        if ($request->input('role') === 'seller') {
            $rules['business_name'] = [
                'required',
                'string',
                'max:255',
                \Illuminate\Validation\Rule::unique('users', 'business_name')->ignore($existingUser?->id),
            ];
            $rules['organization_name'] = ['nullable', 'string', 'max:255'];
            $rules['shop_image'] = ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'];
            $rules['permit'] = ['required', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:10240'];
            $rules['permit_issue_date'] = ['required', 'date'];
            $rules['permit_expiry_date'] = ['required', 'date', 'after_or_equal:permit_issue_date'];
        }

        $validator = Validator::make($request->all(), $rules);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $data = $validator->validated();

        if ($existingUser) {
            $existingUser->update([
                'fullname' => $data['fullname'],
                'email' => $data['email'] ?: $existingUser->email,
                'phone' => $data['phone'] ?? $existingUser->phone,
                'google_id' => $data['google_id'],
                'role' => $data['role'],
                'status' => in_array($data['role'], ['seller', 'reseller']) ? 'pending' : 'active',
                'business_name' => $data['business_name'] ?? $existingUser->business_name,
            ]);
            $user = $existingUser;
        } else {
            $baseUsername = 'g' . substr(preg_replace('/[^a-z0-9]/', '', strtolower($data['google_id'])), 0, 12);
            $username = $baseUsername;
            $suffix = 1;

            while (User::where('username', $username)->exists()) {
                $username = $baseUsername . $suffix;
                $suffix++;
            }

            $user = User::create([
                'fullname' => $data['fullname'],
                'username' => $username,
                'email' => $data['email'],
                'phone' => $data['phone'] ?? null,
                'google_id' => $data['google_id'],
                'role' => $data['role'],
                'password' => null,
                'status' => in_array($data['role'], ['seller', 'reseller']) ? 'pending' : 'active',
                'business_name' => $data['business_name'] ?? null,
            ]);
        }

        if (in_array($user->role, ['seller', 'reseller'])) {
            $permitPath = null;
            if ($request->hasFile('permit')) {
                $permitPath = $request->file('permit')->store('permits', 'public');
            }

            $shopImagePath = null;
            if ($request->hasFile('shop_image')) {
                $shopImagePath = $request->file('shop_image')->store('sellers', 'public');
            }

            $issueDate = Carbon::parse($data['permit_issue_date']);
            $expiryDate = Carbon::parse($data['permit_expiry_date']);

            $farmStatus = $user->status === 'verified' ? 'approved' : 'pending';

            if ($expiryDate->isPast()) {
                $farmStatus = 'suspended';
                $user->status = 'suspended';
                $user->save();
            }

            \App\Models\Farm::updateOrCreate(
                ['user_id' => $user->id],
                [
                    'name' => $data['business_name'] ?? ($user->fullname . ' Farm'),
                    'organization_name' => $data['organization_name'] ?? null,
                    'permit_status' => $farmStatus,
                    'permit_file' => $permitPath,
                    'shop_image' => $shopImagePath,
                    'permit_issue_date' => $issueDate->toDateString(),
                    'permit_expiry_date' => $expiryDate->toDateString(),
                    'location' => 'Roxas City, Capiz',
                    'description' => 'Newly registered local poultry farm.',
                    'rating' => 5.0,
                ]
            );
        }

        $token = $user->createToken('api-token')->plainTextToken;

        ActivityLogService::log('User registered via Google', $user->id);

        if (in_array($user->role, ['seller', 'reseller'])) {
            $user->load('farm');
        }

        return response()->json(['user' => $user, 'token' => $token]);
    }

    public function googleRiderRegister(Request $request)
    {
        // Support alternative field names for file uploads
        if (!$request->hasFile('photo') && $request->hasFile('photo_2x2')) {
            $request->files->set('photo', $request->file('photo_2x2'));
        }
        if (!$request->hasFile('license') && $request->hasFile('license_photo')) {
            $request->files->set('license', $request->file('license_photo'));
        }

        $existingUser = User::where('google_id', $request->input('google_id'))
            ->when($request->filled('email'), fn ($q) => $q->orWhere('email', $request->input('email')))
            ->first();

        $rules = [
            'google_id'    => ['required', 'string'],
            'fullname'     => ['required', 'string', 'max:255', 'regex:/^[\pL\s\.\'\-]+$/u'],
            'email'        => ['nullable', 'email', 'max:255'],
            'phone'        => ['required', 'string', 'max:30'],
            'address'      => ['required', 'string', 'max:500'],
            'photo'        => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'license'      => ['required', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120'],
            'vehicle_type' => ['nullable', 'string', 'max:100'],
            'plate_number' => ['nullable', 'string', 'max:50'],
        ];

        $validator = Validator::make($request->all(), $rules);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $data = $validator->validated();

        $photoPath = $request->hasFile('photo')
            ? $request->file('photo')->store('riders', 'public')
            : null;

        $licensePath = $request->hasFile('license')
            ? $request->file('license')->store('rider_licenses', 'public')
            : null;

        if ($existingUser) {
            $existingUser->update([
                'fullname'  => $data['fullname'],
                'email'     => $data['email'] ?? $existingUser->email,
                'google_id' => $data['google_id'],
                'phone'     => $data['phone'],
                'role'      => 'rider',
                'status'    => 'pending',
            ]);
            $user = $existingUser;
        } else {
            // Auto-generate a username from the rider's full name
            $baseUsername = preg_replace('/[^A-Za-z0-9]/', '', strtolower($data['fullname']));
            if (empty($baseUsername)) {
                $baseUsername = 'rider_' . Str::random(6);
            }
            $username = substr($baseUsername, 0, 15);
            $suffix = 1;
            while (User::where('username', $username)->exists()) {
                $username = substr($baseUsername, 0, 12) . $suffix;
                $suffix++;
            }

            $user = User::create([
                'fullname'  => $data['fullname'],
                'username'  => $username,
                'email'     => $data['email'] ?? null,
                'google_id' => $data['google_id'],
                'phone'     => $data['phone'],
                'password'  => null,
                'role'      => 'rider',
                'status'    => 'pending',
            ]);
        }

        $rider = \App\Models\Rider::updateOrCreate(
            ['user_id' => $user->id],
            [
                'fullname'           => $data['fullname'],
                'phone'              => $data['phone'],
                'address'            => $data['address'],
                'photo_path'         => $photoPath,
                'license_photo_path' => $licensePath,
                'vehicle_type'       => $data['vehicle_type'] ?? null,
                'plate_number'       => $data['plate_number'] ?? null,
                'status'             => 'pending',
            ]
        );

        $token = $user->createToken('api-token')->plainTextToken;

        ActivityLogService::log(
            "Rider application submitted via Google: {$user->fullname} ({$user->username})",
            $user->id
        );

        return response()->json([
            'message' => 'Rider application submitted via Google! Your account is pending administrator approval.',
            'user'    => $user->load('rider'),
            'token'   => $token,
        ], 201);
    }

    public function forgotPassword(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'username' => ['required', 'string', 'alpha_num', 'exists:users,username'],
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $user = User::where('username', $request->input('username'))->first();

        if (! $user || ! $user->password) {
            return response()->json(['message' => 'This account uses Google sign-in. Password reset is not available.'], 422);
        }

        $email = $user->email ?? ($user->username . '@poultrylink.local');
        $token = Str::random(64);

        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => $email],
            ['token' => Hash::make($token), 'created_at' => now()],
        );

        ActivityLogService::log('Password reset requested', $user->id);

        return response()->json([
            'message' => 'Password reset link generated.',
            'reset_token' => $token,
            'username' => $user->username,
        ]);
    }

    public function resetPassword(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'username' => ['required', 'string', 'alpha_num', 'exists:users,username'],
            'token' => ['required', 'string'],
            'password' => ['required', 'string', 'min:6', 'max:72', 'confirmed'],
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $user = User::where('username', $request->input('username'))->first();
        $email = $user->email ?? ($user->username . '@poultrylink.local');

        $record = DB::table('password_reset_tokens')->where('email', $email)->first();

        if (! $record || ! Hash::check($request->input('token'), $record->token)) {
            return response()->json(['message' => 'Invalid or expired reset token'], 422);
        }

        if (now()->diffInMinutes($record->created_at) > 60) {
            DB::table('password_reset_tokens')->where('email', $email)->delete();

            return response()->json(['message' => 'Reset token has expired'], 422);
        }

        $user->update(['password' => Hash::make($request->input('password'))]);
        DB::table('password_reset_tokens')->where('email', $email)->delete();

        ActivityLogService::log('Password reset completed', $user->id);

        return response()->json(['message' => 'Password updated successfully']);
    }

    public function logout(Request $request)
    {
        $token = $request->bearerToken();

        if (! $token) {
            return response()->json(['message' => 'No token provided'], 401);
        }

        $pat = PersonalAccessToken::findToken($token);

        if (! $pat) {
            return response()->json(['message' => 'Invalid token'], 401);
        }

        $user = $pat->tokenable;
        ActivityLogService::log('User logged out', $user->id ?? null);

        $pat->delete();

        return response()->json(['message' => 'Logged out']);
    }

    public function profile(Request $request)
    {
        $user = $request->user();
        if (in_array($user->role, ['seller', 'reseller'])) {
            $user->load('farm');
        } elseif ($user->role === 'rider') {
            $user->load('rider');
        }
        return response()->json(['user' => $user]);
    }

    public function updateProfile(Request $request)
    {
        $user = $request->user();

        $validator = Validator::make($request->all(), [
            'fullname' => ['sometimes', 'string', 'max:255', 'regex:/^[\pL\s\.\'\-]+$/u'],
            'email' => ['sometimes', 'nullable', 'email', 'max:255', 'unique:users,email,' . $user->id],
            'phone' => ['sometimes', 'nullable', 'string', 'max:30'],
            'password' => ['sometimes', 'string', 'min:6', 'max:72', 'confirmed'],
            'current_password' => ['required_with:password', 'string'],
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $data = $validator->validated();

        if (isset($data['password'])) {
            if (! $user->password || ! Hash::check($data['current_password'], $user->password)) {
                return response()->json(['message' => 'Current password is incorrect'], 422);
            }
            $user->password = Hash::make($data['password']);
        }

        $user->fill(collect($data)->only(['fullname', 'email', 'phone'])->toArray());
        $user->save();

        ActivityLogService::log('Profile updated', $user->id);

        $freshUser = $user->fresh();
        if (in_array($freshUser->role, ['seller', 'reseller'])) {
            $freshUser->load('farm');
        } elseif ($freshUser->role === 'rider') {
            $freshUser->load('rider');
        }

        return response()->json(['user' => $freshUser]);
    }
}
