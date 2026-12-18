import { forgotPasswordBodySchema, messageResponseSchema, type ForgotPasswordBody } from "@time-tracker/shared";
import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { AuthLayout } from "@/components/auth-layout";
import { FormField } from "@/components/form-field";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { errorMessage } from "@/lib/api";
import { validate, type FieldErrors } from "@/lib/forms";
import { useAuth } from "@/providers/auth-provider";

export default function ForgotPasswordScreen() {
  const { request } = useAuth();
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<FieldErrors<ForgotPasswordBody>>({});

  const reset = useMutation({
    mutationFn: (body: ForgotPasswordBody) =>
      request("/auth/forgot-password", { method: "POST", body, schema: messageResponseSchema }),
  });

  const submit = () => {
    const result = validate(forgotPasswordBodySchema, { email });
    setErrors(result.errors ?? {});
    if (result.data !== null) reset.mutate(result.data);
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace("/sign-in"));

  if (reset.isSuccess) {
    return (
      <AuthLayout title="Check your email" subtitle={reset.data.message}>
        <View className="gap-5">
          <Text className="leading-6 text-muted-foreground">
            The link opens a page where you choose a new password. It can take a minute to arrive; check your spam
            folder too.
          </Text>
          <Button size="lg" onPress={back}>
            <Text>Back to sign in</Text>
          </Button>
        </View>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Reset your password" subtitle="Enter your email and we'll send you a link to choose a new one.">
      <View className="gap-5">
        {reset.isError ? <Notice tone="error">{errorMessage(reset.error)}</Notice> : null}
        <FormField
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={submit}
          autoFocus
        />
        <Button size="lg" onPress={submit} disabled={reset.isPending}>
          <Text>{reset.isPending ? "Sending…" : "Send reset link"}</Text>
        </Button>
        <Button variant="ghost" onPress={back}>
          <Text>Back to sign in</Text>
        </Button>
      </View>
    </AuthLayout>
  );
}
