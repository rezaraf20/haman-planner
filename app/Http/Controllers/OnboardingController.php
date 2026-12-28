<?php
declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Goal;
use App\Models\Project;
use App\Services\Analytics\ProductEvents;
use App\Services\Billing\Entitlements;
use App\Services\Planner\PlannerService;
use App\Support\Locales;
use App\Support\Timezones;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

/** Short first-run flow: profile → main goal → Telegram (optional) → AI intro. */
final class OnboardingController extends Controller
{
    public const STEPS = 4;

    /** Starter templates per role: [fa, en]; the first item is the project, the rest are tasks. */
    public const TEMPLATES = [
        'student' => [['دانشجو / کنکوری', 'Student'], ['برنامه درسی', 'Study plan'], ['فهرست درس‌ها و تاریخ امتحان‌ها را بنویس', 'List subjects and exam dates'], ['برنامه مطالعه این هفته را بچین', 'Plan this week’s study'], ['۴۵ دقیقه مطالعه با تمرکز', '45 minutes of focused study']],
        'freelancer' => [['فریلنسر', 'Freelancer'], ['پروژه مشتری', 'Client project'], ['محدوده کار و تحویل‌دادنی‌ها را مشخص کن', 'Define scope and deliverables'], ['زمان‌بندی تحویل را تعیین کن', 'Set the delivery schedule'], ['پیگیری پرداخت مشتری', 'Follow up on the client payment']],
        'manager' => [['مدیر', 'Manager'], ['کارهای تیم', 'Team work'], ['سه اولویت این هفته را مشخص کن', 'Pick this week’s three priorities'], ['کارهای قابل واگذاری را فهرست کن', 'List tasks to delegate'], ['مرور آخر هفته', 'End of week review']],
        'personal' => [['رشد فردی', 'Personal'], ['رشد شخصی', 'Personal growth'], ['یک عادت کوچک انتخاب کن', 'Choose one small habit'], ['۲۰ دقیقه مطالعه', 'Read for 20 minutes'], ['۳۰ دقیقه پیاده‌روی', 'Walk for 30 minutes']],
    ];

    public function show(Request $request, Entitlements $entitlements): View|RedirectResponse
    {
        $step = max(1, min(self::STEPS, (int) $request->query('step', 1)));
        if ($request->user()->onboarded_at === null) {
            ProductEvents::record($request->user(), ProductEvents::ONBOARDING_STARTED, [], true);
        }
        return view('onboarding.show', [
            'step' => $step,
            'user' => $request->user(),
            'timezones' => Timezones::options(),
            'aiLimit' => $entitlements->limit($request->user(), 'ai_requests'),
        ]);
    }

    public function store(Request $request, int $step, PlannerService $planner): RedirectResponse
    {
        $user = $request->user();
        if ($step === 1) {
            $data = $request->validate([
                'name' => ['required', 'string', 'max:120'],
                'locale' => ['required', Rule::in(Locales::SUPPORTED)],
                'timezone' => ['required', 'timezone:all'],
            ]);
            $user->forceFill(['name' => trim($data['name']), 'locale' => $data['locale'], 'timezone' => $data['timezone']])->save();
            $request->session()->put('locale', $data['locale']);
        } elseif ($step === 2) {
            $data = $request->validate([
                'goal' => ['nullable', 'string', 'max:255'],
                'task' => ['nullable', 'string', 'max:255'],
                'role' => ['nullable', Rule::in(array_keys(self::TEMPLATES))],
            ]);
            // Only for an empty account, so going back and resubmitting does not duplicate it.
            if (filled($data['role'] ?? null) && ! Project::query()->exists()) {
                $i = app()->getLocale() === 'fa' ? 0 : 1;
                $items = array_slice(self::TEMPLATES[$data['role']], 1);
                $project = Project::create(['title' => $items[0][$i], 'status' => 'active']);
                foreach (array_slice($items, 1) as $item) {
                    $planner->createTask(['title' => $item[$i], 'project_id' => $project->id, 'status' => 'inbox']);
                }
            }
            $goal = filled($data['goal'] ?? null) ? Goal::create(['title' => trim($data['goal']), 'status' => 'active', 'importance' => 80, 'weight' => 1]) : null;
            if (filled($data['task'] ?? null)) {
                $planner->createTask(['title' => trim($data['task']), 'goal_id' => $goal?->id, 'status' => 'inbox']);
            }
        }

        if ($step === 3) {
            $user->forceFill(['preferences' => array_merge(is_array($user->preferences) ? $user->preferences : [], [
                'ritual_bot_nudges' => $request->boolean('ritual_bot_nudges'),
            ])])->save();
        }

        if ($step >= self::STEPS) {
            return $this->finish($request);
        }
        return redirect()->route('onboarding', ['step' => $step + 1]);
    }

    public function skip(Request $request): RedirectResponse
    {
        return $this->finish($request);
    }

    private function finish(Request $request): RedirectResponse
    {
        $user = $request->user();
        if ($user->onboarded_at === null) {
            $user->forceFill(['onboarded_at' => now()])->save();
            ProductEvents::record($user, ProductEvents::ONBOARDING_COMPLETED, [], true);
        }
        return redirect()->route('planner.app')->with('status', __('onboarding.done'));
    }
}
