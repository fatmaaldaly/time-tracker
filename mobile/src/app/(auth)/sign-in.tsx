import { loginBodySchema, loginResponseSchema, type LoginBody } from "@time-tracker/shared";
import { useMutation } from "@tanstack/react-query";
import { Link } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { type TextInput, View } from "react-native";
import { AuthLayout } from "@/components/auth-layout";
import { FormField } from "@/components/form-field";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { errorMessage } from "@/lib/api";
import { validate, type FieldErrors } from "@/lib/forms";
import { useAuth } from "@/providers/auth-provider";

type InputRef = ComponentRef<typeof TextInput>;

export default function SignInScreen() {
  const { state, request, signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors<LoginBody>>({});
  const passwordRef = useRef<InputRef>(null);

  const login = useMutation({
    mutationFn: (body: LoginBody) =>
      request("/auth/login", { method: "POST", body, schema: loginResponseSchema }),
    onSuccess: ({ session, user }) => signIn(session, user),
  });

  const submit = () => {
    const result = validate(loginBodySchema, { email, password });
    setErrors(result.errors ?? {});
    if (result.data !== null) login.mutate(result.data);
  };

  const expired = state.status === "signed-out" && state.reason === "expired";

  return (
    <AuthLayout title="Sign in" subtitle="Clock in, take your breaks and keep track of your hours.">
      <View className="gap-5">
        {expired && !login.isError ? (
          <Notice tone="info">Your session has expired. Sign in again to carry on.</Notice>
        ) : null}
        {login.isError ? <Notice tone="error">{errorMessage(login.error)}</Notice> : null}

        <FormField
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          submitBehavior="submit"
        />
        <FormField
          ref={passwordRef}
          label="Password"
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          secret
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />

        <View className="items-end">
          <Link href="/forgot-password" asChild>
            <Button variant="link" size="sm" className="px-0">
              <Text>Forgot password?</Text>
            </Button>
          </Link>
        </View>

        <Button size="lg" onPress={submit} disabled={login.isPending}>
          <Text>{login.isPending ? "Signing in…" : "Sign in"}</Text>
        </Button>

        <View className="flex-row items-center justify-center gap-1">
          <Text variant="muted">New here?</Text>
          <Link href="/register" asChild>
            <Button variant="link" size="sm" className="px-1">
              <Text>Create an account</Text>
            </Button>
          </Link>
        </View>
      </View>
    </AuthLayout>
  );
}
