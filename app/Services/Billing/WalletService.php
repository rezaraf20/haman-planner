<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\User;
use Illuminate\Support\Facades\DB;

/** Pays for AI calls beyond the monthly allowance from the user's Toman wallet. */
final class WalletService
{
    public function balance(int $userId): int
    {
        return (int) DB::table('wallet_transactions')->where('user_id', $userId)->sum('amount');
    }

    private function setting(string $key): int
    {
        return (int) \App\Support\AppSettings::all()[$key];
    }

    /** Off until the admin sets a dollar rate. */
    public function enabled(): bool
    {
        return $this->setting('wallet_usd_rate') > 0;
    }

    /** Charges one AI call if the user is past the plan allowance; the balance never goes below zero. */
    public function chargeAi(int $userId, ?float $usd): void
    {
        $user = User::query()->find($userId);
        if (! $user || ! $usd || ! $this->enabled()) {
            return;
        }
        $entitlements = app(Entitlements::class);
        $limit = $entitlements->limit($user, 'ai_requests');
        if ($limit === null || $entitlements->used($user, 'ai_requests') <= $limit) {
            return;
        }
        $toman = (int) ceil($usd * $this->setting('wallet_usd_rate') * (1 + $this->setting('wallet_margin_percent') / 100));

        DB::transaction(function () use ($userId, $toman) {
            User::query()->whereKey($userId)->lockForUpdate()->first(); // serialise per user
            $charge = min($toman, $this->balance($userId));
            if ($charge > 0) {
                DB::table('wallet_transactions')->insert(['user_id' => $userId, 'amount' => -$charge, 'type' => 'ai_usage', 'created_at' => now(), 'updated_at' => now()]);
            }
        });
    }
}
