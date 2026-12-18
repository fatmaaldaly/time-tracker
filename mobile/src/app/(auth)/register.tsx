import { registerBodySchema, registerResponseSchema, type RegisterBody } from "@time-tracker/shared";
import { useMutation } from "@tanstack/react-query";
import { Link, router } from "expo-router";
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

export default function RegisterScreen() {
  const { request, signIn } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors<RegisterBody>>({});
  const emailRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);

  const register = useMutation({
    mutationFn: (body: RegisterBody) =>
      request("/auth/register", { method: "POST", body, schema: registerResponseSchema }),
    onSuccess: async ({ session, user }) => {
      if (session !== null && user !== null) await signIn(session, user);
    },
  });

  const submit = () => {
    const result = validate(registerBodySchema, { name, email, password });
    setErrors(result.errors ?? {});
    if (result.data !== null) register.mutate(result.data);
  };

  if (register.data?.emailConfirmationRequired) {
    return (
      <AuthLayout title="Check your email" subtitle={`We sent a confirmation link to ${register.data.user?.email ?? email}.`}>
        <View className="gap-5">
          <Text className="leading-6 text-muted-foreground">
            Open the link to confirm your account, then come back and sign in.
          </Text>
          <Button size="lg" onPress={() => router.replace("/sign-in")}>
            <Text>Back to sign in</Text>
          </Button>
        </View>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create your account" subtitle="Your manager can then plan your shifts and see your hours.">
      <View className="gap-5">
        {register.isError ? <Notice tone="error">{errorMessage(register.error)}</Notice> : null}

        <FormField
          label="Full name"
          value={name}
          onChangeText={setName}
          error={errors.name}
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          onSubmitEditing={() => emailRef.current?.focus()}
          submitBehavior="submit"
        />
        <FormField
          ref={emailRef}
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
        <View className="gap-1.5">
          <FormField
            ref={passwordRef}
            label="Password"
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            secret
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          {errors.password === undefined ? <Text variant="muted">At least 8 characters.</Text> : null}
        </View>

        <Button size="lg" onPress={submit} disabled={register.isPending} className="mt-2">
          <Text>{register.isPending ? "Creating account…" : "Create account"}</Text>
        </Button>

        <View className="flex-row items-center justify-center gap-1">
          <Text variant="muted">Already have an account?</Text>
          <Link href="/sign-in" asChild>
            <Button variant="link" size="sm" className="px-1">
              <Text>Sign in</Text>
            </Button>
          </Link>
        </View>
      </View>
    </AuthLayout>
  );
}
