<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Invite link: discount on the invitee's first Toman purchase, wallet reward for the inviter. */
final class ReferralService
{
    public function code(User $user): string
    {
        if (! $user->referral_code) {
            $user->forceFill(['referral_code' => Str::lower(Str::random(10))])->save();
        }

        return $user->referral_code;
    }

    public function attach(User $invitee, ?string $code): void
    {
        $inviter = $code ? User::query()->where('referral_code', $code)->where('is_active', true)->first() : null;
        if ($inviter && $inviter->id !== $invitee->id) {
            $invitee->forceFill(['referred_by' => $inviter->id])->save();
        }
    }

    public function eligible(User $user): bool
    {
        return $user->referred_by !== null
            && ! Payment::withoutGlobalScopes()->where('user_id', $user->id)->where('status', 'paid')->where('billing_interval', '!=', 'wallet')->exists();
    }

    public function discounted(User $user, int $amount, string $currency): int
    {
        if ($currency !== 'IRT' || ! $this->eligible($user)) {
            return $amount;
        }

        return $amount - intdiv($amount * (int) config('billing.referral.discount_percent', 5), 100);
    }

    /** Call inside the transaction that marked the payment paid. */
    public function reward(Payment $payment): void
    {
        $invitee = User::query()->find($payment->user_id);
        $first = ! Payment::withoutGlobalScopes()->where('user_id', $payment->user_id)->where('status', 'paid')->where('billing_interval', '!=', 'wallet')->whereKeyNot($payment->id)->exists();
        if (! $invitee?->referred_by || $payment->billing_interval === 'wallet' || $payment->currency !== 'IRT' || ! $first) {
            return;
        }
        DB::table('wallet_transactions')->insertOrIgnore([
            'user_id' => $invitee->referred_by,
            'amount' => intdiv((int) $payment->amount * (int) config('billing.referral.reward_percent', 10), 100),
            'type' => 'referral_reward',
            'payment_id' => $payment->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function balance(User $user): int
    {
        return (int) DB::table('wallet_transactions')->where('user_id', $user->id)->sum('amount');
    }
}
